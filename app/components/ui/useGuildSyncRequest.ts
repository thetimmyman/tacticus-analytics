'use client'

import { useEffect, useRef, useState } from 'react'
import { useToast } from '@/app/hooks/useToast'

type Result = {
  kind: 'success' | 'error' | 'info' | 'warning'
  message: string
  title?: string
  wait?: number
}

function record(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object'
    ? (value as Record<string, unknown>)
    : {}
}

function syncResult(response: Response, payload: unknown): Result {
  const data = record(payload)
  const error = record(data.error)
  const meta = record(error.metadata)
  // Nothing is wrong with the key: the server says when requests resume.
  if (meta.resetPause === true && typeof error.message === 'string') {
    return { kind: 'info', message: error.message, title: 'Sync paused' }
  }
  if (response.status === 429) {
    const retry = meta.retryAfter ?? data.retryAfter
    const wait =
      typeof retry === 'number' && Number.isFinite(retry) && retry > 0
        ? Math.ceil(retry)
        : 30
    return {
      kind: 'warning',
      message:
        'Please wait ' +
        wait +
        (wait === 1 ? ' second' : ' seconds') +
        ' before syncing again.',
      wait
    }
  }
  if (meta.partial === true || data.partial === true) {
    return {
      kind: 'error',
      message: 'Only part of the guild data was updated.'
    }
  }
  if (
    response.ok &&
    (response.status === 202 || data.skipped === 'sync_in_progress')
  ) {
    return {
      kind: 'info',
      message: 'A guild sync is already running.',
      wait: 30
    }
  }
  if (response.ok && data.success === true && !data.skipped) {
    const count = data.battles_synced ?? data.battlesSynced
    const message =
      typeof count === 'number' && Number.isSafeInteger(count) && count >= 0
        ? count === 0
          ? 'No new battles found.'
          : count === 1
            ? 'Synced 1 battle.'
            : 'Synced ' + count + ' battles.'
        : 'Guild data updated.'
    return { kind: 'success', message, wait: 30 }
  }
  if (meta.requiresNewKey === true || data.requiresNewKey === true) {
    return {
      kind: 'error',
      message: 'Ask a guild leader to check the saved API key.'
    }
  }
  if (meta.requiresOnboarding === true || data.requiresOnboarding === true) {
    return { kind: 'error', message: 'Complete guild setup before syncing.' }
  }
  if (response.status === 401 || response.status === 403) {
    return {
      kind: 'error',
      message: 'Check your sign-in and guild membership.'
    }
  }
  return {
    kind: 'error',
    message: 'Couldn’t update guild data. Check the saved key and try again.'
  }
}

const titles = {
  error: 'Sync failed',
  info: 'Sync in progress',
  warning: 'Sync cooldown',
  success: 'Sync completed'
}

/** Only the button requests an update. A completed request is separate from
 * the freshness reading, which always comes from the server. */
export function useGuildSyncRequest(
  guildCode: string | null,
  refresh: () => void
) {
  const { toast } = useToast()
  const [pending, setPending] = useState(false)
  const [result, setResult] = useState<Result | null>(null)
  const [cooldown, setCooldown] = useState(false)
  const request = useRef<AbortController | null>(null)
  const release = useRef<number | undefined>(undefined)

  useEffect(
    () => () => {
      const controller = request.current
      request.current = null
      controller?.abort()
      window.clearTimeout(release.current)
    },
    []
  )

  async function sync() {
    if (!guildCode || request.current || release.current != null) return
    const controller = new AbortController()
    request.current = controller
    setPending(true)
    setResult(null)
    const timeout = window.setTimeout(() => controller.abort(), 105_000)
    let outcome: Result
    try {
      const response = await fetch('/api/guild/trigger-sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ guild_code: guildCode, use_stored_key: true }),
        signal: controller.signal
      })
      outcome = syncResult(response, await response.json())
    } catch {
      outcome = {
        kind: 'error',
        message:
          'Couldn’t confirm the sync. Check the last update before trying again.'
      }
    } finally {
      window.clearTimeout(timeout)
    }
    if (request.current !== controller) return
    request.current = null
    setPending(false)
    setResult(outcome)
    toast[outcome.kind](outcome.title ?? titles[outcome.kind], outcome.message)
    if (outcome.kind === 'success') refresh()
    if (outcome.wait) {
      setCooldown(true)
      release.current = window.setTimeout(() => {
        release.current = undefined
        setCooldown(false)
        setResult(null)
        refresh()
      }, outcome.wait * 1000)
    }
  }
  return { sync, pending, result, cooldown }
}

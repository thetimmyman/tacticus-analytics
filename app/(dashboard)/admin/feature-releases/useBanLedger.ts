'use client'

import { useEffect, useRef, useState } from 'react'
import { readAdminData, useAdminRead } from './useAdminRead'
import {
  groupBans,
  identifiers,
  mergeBanPages,
  parseBanPage,
  stillActive,
  type BanGroup
} from './ban-ledger'

const path = '/api/admin/users/bans?history_limit=100'
const read = (signal: AbortSignal, cursor?: string) =>
  readAdminData(
    cursor ? path + '&history_cursor=' + encodeURIComponent(cursor) : path,
    parseBanPage,
    signal
  )

export function useBanLedger(onLifted: (msg: string) => void) {
  const { data, failed, refresh, replace } = useAdminRead(path, parseBanPage)
  const request = useRef<AbortController | null>(null)
  const [pending, setPending] = useState<'more' | 'lift' | null>(null)
  const [stale, setStale] = useState(false)
  const [warning, setWarning] = useState('')
  const [time, setTime] = useState(() => Date.now())
  const [review, setReview] = useState<BanGroup | null>(null)
  const feedback = useRef<HTMLDivElement>(null)
  useEffect(() => () => request.current?.abort(), [])
  useEffect(() => {
    if (!data) return
    let timer: number | undefined
    const times = data.active.flatMap((row) =>
      row.expires_at ? [Date.parse(row.expires_at)] : []
    )
    function tick() {
      const now = Date.now()
      setTime(now)
      const next = times.reduce(
        (soon, ms) => (ms > now ? Math.min(soon, ms) : soon),
        Infinity
      )
      if (Number.isFinite(next))
        timer = window.setTimeout(tick, Math.min(2147483647, next - now + 1))
    }
    tick()
    return () => window.clearTimeout(timer)
  }, [data])
  function alert(message: string) {
    setWarning(message)
    requestAnimationFrame(() => {
      feedback.current?.focus()
      feedback.current?.scrollIntoView?.({ block: 'center' })
    })
  }

  async function update(action: 'more' | 'lift', reason = '') {
    if (!data || request.current) return
    const controller = new AbortController()
    const { signal } = controller
    const timer = window.setTimeout(() => controller.abort(), 30000)
    request.current = controller
    setWarning('')
    setPending(action)
    try {
      if (action === 'more') {
        if (!data.next) return
        const [older, recent] = await Promise.all([
          read(signal, data.next),
          read(signal)
        ])
        signal.throwIfAborted()
        replace(mergeBanPages(data, older, recent))
        return
      }
      if (!review) return
      const current = await read(signal)
      signal.throwIfAborted()
      if (!stillActive(review, current)) {
        replace(current)
        alert(
          'The ban changed or expired. Check the refreshed list. No lift was sent.'
        )
        return
      }
      const response = await fetch('/api/admin/users/bans/lift', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal,
        body: JSON.stringify({
          ban_group_id: review.id,
          lift_reason: reason.trim() || null
        })
      })
      if (!response.ok) throw new Error()
      const result = await response.json()
      const after = await read(signal)
      signal.throwIfAborted()
      replace(after)
      if (
        result.success !== true ||
        result.liftedCount !== review.rows.length ||
        after.active.some((row) => row.ban_group_id === review.id)
      ) {
        alert(
          'Could not confirm the lift. Check the updated list before trying again.'
        )
        return
      }
      onLifted('Lifted ban across ' + identifiers(result.liftedCount))
    } catch {
      if (action === 'more')
        alert(
          'Could not load older history. The records already loaded are still here.'
        )
      else {
        setStale(true)
        alert(
          'Could not confirm the lift. Refresh to check the latest status before trying again.'
        )
      }
    } finally {
      window.clearTimeout(timer)
      request.current = null
      setPending(null)
      setReview(null)
    }
  }
  return {
    data,
    failed,
    stale,
    refresh: () => {
      setWarning('')
      setStale(false)
      refresh()
    },
    pending,
    warning,
    review,
    setReview,
    update,
    feedback,
    groups: data ? groupBans(data, time) : []
  }
}

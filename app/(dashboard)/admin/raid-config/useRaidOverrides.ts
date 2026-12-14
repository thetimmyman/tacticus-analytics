import { useCallback, useEffect, useRef, useState } from 'react'
import { formatGuildDisplayLabel, isGuildUuid } from '@/app/lib/format/guild'
import { validateProgressionConfig } from '@/app/lib/boss-assignments/progression-config-shared'

const endpoint = '/api/admin/progression-config'
interface ProgressionConfigRow {
  id: string
  scope: string
  guild_label?: string | null
  game_version: string | null
  first_pass_sequence: string[]
  loop_sequence: string[]
  loop_start_stage: string
  is_active: boolean
  created_at: string
  updated_at: string
}

function stageRule(row: ProgressionConfigRow) {
  try {
    return validateProgressionConfig(
      {
        firstPassSequence: row.first_pass_sequence,
        loopSequence: row.loop_sequence,
        loopStartStage: row.loop_start_stage,
        gameVersion: row.game_version
      },
      'override'
    )
  } catch {
    return null
  }
}

function toOverride(row: ProgressionConfigRow) {
  if (
    !row.id ||
    typeof row.scope !== 'string' ||
    !row.scope.trim() ||
    typeof row.is_active !== 'boolean'
  )
    throw Error('Missing override details')
  const label = formatGuildDisplayLabel({
    display_name: row.guild_label,
    guild_code: row.scope
  })
  const identified = !isGuildUuid(row.scope) || label !== 'Guild'
  return {
    id: row.id,
    scope: row.scope,
    guild: identified ? label : null,
    active: row.is_active,
    version: row.game_version?.trim() || 'Unversioned',
    updated: row.updated_at,
    rule: stageRule(row)
  }
}
export type Override = ReturnType<typeof toOverride>

async function readOverrides(signal: AbortSignal): Promise<Override[]> {
  const response = await fetch(endpoint, { signal, cache: 'no-store' })
  if (!response.ok) throw Error('Could not read overrides')
  const payload = await response.json()
  if (!Array.isArray(payload?.configs)) throw Error('Missing override list')
  const configs: ProgressionConfigRow[] = payload.configs
  return configs.filter((config) => config.scope !== 'global').map(toOverride)
}

function guildSnapshot(rows: Override[], scope: string) {
  return JSON.stringify(
    rows
      .filter((row) => row.scope === scope)
      .sort((left, right) => left.id.localeCompare(right.id))
  )
}

type Notice = { kind: 'success' | 'warning'; message: string }

export function useRaidOverrides() {
  const [rows, setRows] = useState<Override[]>([])
  const [notice, setNotice] = useState<Notice | null>(null)
  const [failure, setFailure] = useState<string | null>(null)
  const [pending, setPending] = useState<'refresh' | 'save' | null>('refresh')
  const [selection, setSelection] = useState<Override | null>(null)
  const controller = useRef<AbortController | null>(null)

  const refresh = useCallback(async () => {
    if (controller.current) return
    const request = new AbortController()
    controller.current = request
    const timer = window.setTimeout(() => request.abort(), 15000)
    setPending('refresh')
    setFailure(null)
    setNotice(null)
    try {
      const data = await readOverrides(request.signal)
      if (controller.current === request) setRows(data)
    } catch {
      if (controller.current !== request) return
      setRows([])
      setFailure('We could not load guild overrides. Refresh to try again.')
    } finally {
      window.clearTimeout(timer)
      if (controller.current === request) {
        controller.current = null
        setPending(null)
      }
    }
  }, [])

  useEffect(() => {
    void refresh()
    return () => {
      controller.current?.abort()
      controller.current = null
    }
  }, [refresh])

  async function confirm() {
    if (
      !selection?.guild ||
      controller.current ||
      pending ||
      failure ||
      (!selection.active && !selection.rule)
    )
      return
    const request = new AbortController()
    controller.current = request
    const { signal } = request
    const timer = window.setTimeout(() => request.abort(), 25000)
    setNotice(null)
    setPending('save')
    const { id, scope, guild, version } = selection
    const activate = !selection.active
    let submitted = false
    try {
      // Compare only this guild. The server still switches the active version
      // in one transaction. A separate read cannot lock out concurrent edits.
      const fresh = await readOverrides(signal)
      signal.throwIfAborted()
      if (guildSnapshot(fresh, scope) !== guildSnapshot(rows, scope)) {
        setRows(fresh)
        setNotice({
          kind: 'warning',
          message:
            'The overrides for ' +
            guild +
            ' changed during review. Check the latest versions before trying again.'
        })
        return
      }
      submitted = true
      const response = await fetch(endpoint, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, is_active: activate }),
        signal
      })
      if (!response.ok || (await response.json())?.success !== true)
        throw Error('Save not confirmed')
      signal.throwIfAborted()
      const updated = await readOverrides(signal)
      signal.throwIfAborted()
      setRows(updated)
      const target = updated.find((row) => row.id === id && row.scope === scope)
      const differentActive = updated.some(
        (row) => row.scope === scope && row.id !== id && row.active
      )
      const confirmed =
        target &&
        target.active === activate &&
        target.version === version &&
        JSON.stringify(target.rule) === JSON.stringify(selection.rule) &&
        !differentActive
      setNotice(
        confirmed
          ? {
              kind: 'success',
              message:
                version +
                (activate ? ' is active for ' : ' is no longer active for ') +
                guild +
                '.'
            }
          : {
              kind: 'warning',
              message:
                'We could not confirm this change. Check the current versions for ' +
                guild +
                '.'
            }
      )
    } catch {
      if (controller.current !== request) return
      setRows([])
      setFailure(
        submitted
          ? 'We could not confirm the change for ' +
              guild +
              '. Refresh to check which version is active.'
          : 'We could not check for changes. Refresh before trying again.'
      )
    } finally {
      window.clearTimeout(timer)
      if (controller.current === request) {
        controller.current = null
        setPending(null)
        setSelection(null)
      }
    }
  }
  return {
    rows,
    pending,
    selection,
    setSelection,
    notice,
    failure,
    confirm,
    refresh
  }
}

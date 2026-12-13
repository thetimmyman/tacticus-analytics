'use client'
import { useRef, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { ConfirmDialog } from '@/app/components/ui/ConfirmDialog'
import { mowName } from '@/app/lib/war/meta-insights/meta-insights'
import type { MetaTeam, TeamPayload } from './types'

type ConfirmAction = { team: MetaTeam; machine?: string }
const route = '/api/guild-war/war-room'

async function sendTeam(
  method: 'POST' | 'PATCH' | 'DELETE',
  team: MetaTeam | null,
  refresh: () => Promise<void>,
  values?: Partial<TeamPayload>
) {
  const removing = method === 'DELETE'
  const id = team?.id
  const expectedUpdatedAt = team?.updated_at
  const params = new URLSearchParams({
    id: id ?? '',
    expectedUpdatedAt: expectedUpdatedAt ?? ''
  })
  const response = await fetch(
    route + (removing ? '?' + params.toString() : ''),
    {
      method,
      ...(removing
        ? {}
        : {
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ ...values, id, expectedUpdatedAt })
          })
    }
  )
  if (response.ok) {
    await refresh()
    return
  }
  if (response.status === 409) {
    await refresh()
    throw new Error(
      'This team changed or was removed. Close this dialog to review the latest teams.'
    )
  }
  const result = await response.json().catch(() => null)
  const detail =
    typeof result?.error === 'string'
      ? result.error
      : (result?.error?.message ?? result?.message)
  throw new Error(
    typeof detail === 'string' && detail.trim()
      ? detail
      : removing
        ? 'Could not delete the team.'
        : 'Could not save the team.'
  )
}

export function useSharedActions(
  guild: string | null,
  showSide: (side: MetaTeam['side']) => void
) {
  const client = useQueryClient()
  const [editing, edit] = useState<MetaTeam | null | undefined>(undefined)
  const [pending, confirm] = useState<ConfirmAction>()
  const [busy, setBusy] = useState(false)
  const lock = useRef(false)
  const [error, fail] = useState('')
  const [notice, notify] = useState('')
  const refresh = () => client.invalidateQueries({ queryKey: ['war-room'] })
  function check(team: MetaTeam | null) {
    if (!guild || (team && team.guild_code !== guild))
      throw new Error('Select your own guild before editing.')
  }
  function request(action: ConfirmAction) {
    notify('')
    fail('')
    confirm(action)
  }
  async function save(payload: TeamPayload) {
    if (editing === undefined) return
    check(editing)
    await sendTeam(editing ? 'PATCH' : 'POST', editing, refresh, payload)
    showSide(payload.side)
    notify('Saved ' + payload.name + '.')
  }
  async function submit() {
    if (lock.current || !pending) return
    lock.current = true
    setBusy(true)
    fail('')
    try {
      const { team, machine } = pending
      check(team)
      if (machine)
        await sendTeam('PATCH', team, refresh, {
          heroes: [
            ...team.heroes.filter((h) => h.role !== 'mow'),
            { unitId: machine, role: 'mow' }
          ]
        })
      else await sendTeam('DELETE', team, refresh)
      confirm(undefined)
      notify(
        machine
          ? 'Updated the Machine of War for ' + team.name + '.'
          : 'Deleted ' + team.name + '.'
      )
    } catch (e) {
      fail(
        e instanceof Error ? e.message : 'Could not update the team. Try again.'
      )
    } finally {
      setBusy(false)
      lock.current = false
    }
  }
  const machine = pending?.machine
  const dialog = pending && (
    <ConfirmDialog
      open
      title={machine ? 'Change Machine of War?' : 'Delete shared team?'}
      tone={machine ? 'warning' : 'danger'}
      description={
        machine
          ? 'Use ' +
            mowName(machine) +
            ' for ' +
            pending.team.name +
            '? This replaces the current machine for everyone using the shared team.'
          : 'Remove “' +
            pending.team.name +
            '” from your guild’s shared teams? This cannot be undone.'
      }
      confirmLabel={machine ? 'Change machine' : 'Delete team'}
      busyLabel={machine ? 'Saving…' : 'Deleting…'}
      busy={busy}
      onCancel={() => confirm(undefined)}
      onConfirm={submit}
    >
      {error && (
        <p className="text-sm wrap-anywhere" role="alert">
          {error}
        </p>
      )}
    </ConfirmDialog>
  )
  return {
    editing,
    edit: (team: MetaTeam | null | undefined) => {
      if (team !== undefined) notify('')
      edit(team)
    },
    save,
    notice,
    clear: () => {
      notify('')
      confirm(undefined)
      edit(undefined)
    },
    dialog,
    remove: (team: MetaTeam) => request({ team }),
    useMachine: async (team: MetaTeam, machine: string) =>
      request({ team, machine })
  }
}

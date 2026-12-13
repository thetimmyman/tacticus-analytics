'use client'

import { ProfileMentions } from './ProfileSections'
import { useContext, useEffect, useState } from 'react'
import { Check, LoaderCircle, LockKeyhole, Plus, Users } from 'lucide-react'
import { Button, Chip, Panel, Skeleton } from '@tacticus/ui-kit'

interface MetaTeam {
  id: string
  team_name: string
  description: string | null
}
interface Membership {
  user_id: string
  meta_team_id: string
  source: string
}
interface Props {
  userId: string
  guildCode: string | null
  local?: boolean
}

type State =
  | { kind: 'loading' | 'error' }
  | { kind: 'ready'; teams: MetaTeam[]; roles: Membership[] }

export function MetaTeamMembership({
  userId,
  guildCode,
  local = false
}: Props) {
  if (!guildCode) return null
  return (
    <TeamChoices
      key={JSON.stringify([guildCode, userId])}
      userId={userId}
      guildCode={guildCode}
      local={local}
    />
  )
}

function TeamChoices({
  userId,
  guildCode,
  local
}: {
  userId: string
  guildCode: string
  local: boolean
}) {
  const { refresh } = useContext(ProfileMentions)
  const [state, show] = useState<State>({ kind: 'loading' })
  const [attempt, retry] = useState(0)
  const [pending, setPending] = useState<string | null>(null)
  const [notice, notify] = useState<{ error: boolean; text: string } | null>(
    null
  )
  useEffect(() => {
    const controller = new AbortController()
    const { signal } = controller
    async function load() {
      try {
        const [teamsResult, rolesResult] = await Promise.all([
          fetch('/api/meta-teams', { signal }),
          fetch(
            '/api/player-meta-roles?guild_code=' +
              encodeURIComponent(guildCode),
            { signal }
          )
        ])
        if (!teamsResult.ok || !rolesResult.ok) throw new Error('Unavailable')
        const [{ teams }, { rows }] = await Promise.all([
          teamsResult.json(),
          rolesResult.json()
        ])
        if (!Array.isArray(teams) || !Array.isArray(rows))
          throw new Error('Incomplete membership')
        if (!signal.aborted)
          show({
            kind: 'ready',
            teams,
            roles: rows.filter((row: Membership) => row.user_id === userId)
          })
      } catch {
        if (!signal.aborted) show({ kind: 'error' })
      }
    }
    void load()
    return () => controller.abort()
  }, [attempt, guildCode, userId])

  async function toggle(team: MetaTeam, role: Membership | undefined) {
    if (state.kind !== 'ready' || pending || (role && role.source !== 'self'))
      return
    setPending(team.id)
    notify(null)
    const payload = { user_id: userId, meta_team_id: team.id, source: 'self' }
    try {
      const response = role
        ? await fetch(
            '/api/player-meta-roles?' + new URLSearchParams(payload),
            { method: 'DELETE' }
          )
        : await fetch('/api/player-meta-roles', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
          })
      if (!response.ok) throw new Error('Save failed')
      const body = await response.json()
      if (
        !body?.success ||
        (!role &&
          (body.row?.user_id !== userId ||
            body.row?.meta_team_id !== team.id ||
            body.row?.source !== 'self'))
      )
        throw new Error('No confirmation')
      const roles = role
        ? state.roles.filter((r) => r.meta_team_id !== team.id)
        : [...state.roles, payload]
      show({ ...state, roles })
      if (!local) refresh()
      notify({
        error: false,
        text: team.team_name + (role ? ' removed.' : ' added.')
      })
    } catch {
      notify({
        error: true,
        text:
          'Could not confirm this change to ' + team.team_name + '. Try again.'
      })
    } finally {
      setPending(null)
    }
  }
  const selected =
    state.kind === 'ready'
      ? state.teams.filter((team) =>
          state.roles.some((role) => role.meta_team_id === team.id)
        ).length
      : 0

  return (
    <Panel
      title={
        <span className="flex items-center gap-2">
          <Users className="size-4 shrink-0" aria-hidden="true" />
          {local ? 'Local meta team membership' : 'Meta team membership'}
        </span>
      }
      headingLevel={2}
      className="only:col-span-full"
      meta={
        local
          ? 'Your team choices are saved in this workspace.'
          : 'Pick the teams you run for Herald role mentions. Changes save immediately.'
      }
      actions={
        state.kind === 'ready' && !!state.teams.length ? (
          <Chip>{selected} selected</Chip>
        ) : undefined
      }
    >
      {state.kind === 'loading' ? (
        <div role="status" aria-label="Loading teams">
          <Skeleton className="h-32 w-full rounded-lg" />
        </div>
      ) : state.kind === 'error' ? (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p role="alert" className="text-sm">
            Could not load your teams.
          </p>
          <Button
            type="button"
            variant="outline"
            className="min-h-11 text-sm"
            onClick={() => {
              show({ kind: 'loading' })
              retry(attempt + 1)
            }}
          >
            Try again
          </Button>
        </div>
      ) : (
        state.kind === 'ready' &&
        (state.teams.length === 0 ? (
          <p className="text-sm text-secondary-wh40k">
            No meta teams are available yet.
          </p>
        ) : (
          <div
            className={
              local
                ? 'grid min-w-0 gap-2 sm:grid-cols-2 xl:grid-cols-3'
                : 'grid min-w-0 gap-2 sm:grid-cols-2 xl:grid-cols-1'
            }
          >
            {state.teams.map((team) => {
              const role = state.roles.find((r) => r.meta_team_id === team.id)
              const locked = !!role && role.source !== 'self'
              const saving = team.id === pending
              const Icon = locked
                ? LockKeyhole
                : saving
                  ? LoaderCircle
                  : role
                    ? Check
                    : Plus
              return (
                <button
                  type="button"
                  key={team.id}
                  aria-pressed={!!role}
                  disabled={locked}
                  aria-disabled={locked || !!pending}
                  aria-busy={saving}
                  onClick={() => void toggle(team, role)}
                  className={`flex min-h-11 min-w-0 items-center justify-between gap-2 rounded-lg border px-3 py-2 text-left text-sm text-primary-wh40k enabled:hover:inset-ring-1 disabled:cursor-not-allowed ${role ? 'border-(--accent) bg-[color-mix(in_srgb,var(--accent)_8%,var(--card-bg))]' : 'border-(--card-border)'}`}
                >
                  <span className="min-w-0 wrap-anywhere">
                    <span className="block font-semibold">
                      {team.team_name}
                    </span>
                    {team.description && (
                      <span className="mt-0.5 block text-xs text-secondary-wh40k">
                        {team.description}
                      </span>
                    )}
                    {locked && (
                      <span className="mt-1 block text-xs font-medium">
                        {role.source === 'leader_override'
                          ? 'Set by guild leader'
                          : role.source === 'auto'
                            ? 'Assigned automatically'
                            : 'Managed by guild'}
                      </span>
                    )}
                  </span>
                  <span
                    className={`grid size-7 shrink-0 place-items-center rounded-full ${role ? 'bg-accent-wh40k text-on-accent-wh40k' : 'bg-(--bg-secondary)'}`}
                  >
                    <Icon
                      aria-hidden="true"
                      className={
                        saving ? 'size-4 motion-safe:animate-spin' : 'size-4'
                      }
                    />
                  </span>
                </button>
              )
            })}
          </div>
        ))
      )}
      {notice && (
        <p
          role={notice.error ? 'alert' : 'status'}
          className={`mt-2 rounded-lg p-2 text-sm wrap-anywhere ${notice.error ? 'border border-(--danger) bg-(--error-bg)' : 'bg-(--success-bg)'}`}
        >
          {notice.text}
        </p>
      )}
    </Panel>
  )
}

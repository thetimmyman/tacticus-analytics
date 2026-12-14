'use client'

import { useState, useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'
import { EmptyState } from '@tacticus/ui-kit'
import { dbClient } from '@/app/lib/db/client'
import { FilterBar } from '@/app/components/ui/FilterBar'
import { useMemberLabels } from '@/app/hooks/useMemberLabels'
import { getRoleDisplayName } from '@/app/lib/auth/permissions'
import type { PlayerRole } from '@tacticus/app-core/types'
import type { Boss } from './types'
import { ActivityProfile } from './ActivityProfile'
import { ActivityZone } from './ActivityZone'
import {
  activityOptions,
  buildHours,
  defaultRarities,
  offsetMinutes
} from './activity-hours'

interface PlayerActivityChartProps {
  guildCode: string
  season?: string
  members: Array<{ display_name: string; role?: PlayerRole | null }>
  metaTeams: Array<{ team_name: string; display_name: string }>
  availableBosses?: Boss[]
  userTimezone?: string
}

const select =
  'min-h-11 min-w-0 w-full rounded-lg border border-(--card-border) bg-(--card-bg) pl-2 text-sm text-primary-wh40k [--select-arrow-space:1.5rem] [background-size:16px_16px] [background-position:right_4px_center]'
const button =
  'min-h-11 min-w-11 rounded-lg border border-(--card-border) bg-(--card-bg) px-2 text-sm font-semibold max-[359px]:px-1 max-[359px]:text-xs sm:px-2.5 text-secondary-wh40k hover:bg-(--hover-bg) aria-pressed:bg-[color-mix(in_srgb,var(--primary)_12%,var(--card-bg))] aria-pressed:border-(--primary) aria-pressed:text-primary-wh40k'
const initialFilters = { player: '', role: '', team: '', boss: '' }
const locale = 'en-US'

export function PlayerActivityChart(props: PlayerActivityChartProps) {
  const initial = props.userTimezone || 'UTC'
  const [zone, chooseZone] = useState(initial)
  return (
    <div className="space-y-(--kit-gap)">
      {!props.season && (
        <p className="text-sm text-secondary-wh40k">All seasons</p>
      )}
      <ActivityZone initial={initial} value={zone} change={chooseZone} />
      <BySeason
        key={JSON.stringify([props.guildCode, props.season])}
        {...props}
        offset={offsetMinutes(zone)}
      />
    </div>
  )
}

function BySeason({
  guildCode,
  season,
  members,
  metaTeams,
  availableBosses = [],
  offset
}: PlayerActivityChartProps & { offset: number }) {
  const { labelFor } = useMemberLabels()
  const [filters, change] = useState(initialFilters)
  const { player, role, team, boss } = filters
  const [picked, setPicked] = useState<string[] | null>(null)
  const db = useMemo(() => dbClient(), [])
  const players = [
    ...new Set(members.map((m) => m.display_name).filter(Boolean))
  ].sort((a, b) => a.localeCompare(b, locale))
  const roles = [
    ...new Set(members.flatMap((m) => (m.role ? [m.role] : [])))
  ].sort()
  const base = { p_guild_code: guildCode, p_season: season || undefined }
  const rarities = useQuery({
    queryKey: ['memberData', 'rarities', base],
    staleTime: 300000,
    queryFn: async () => {
      const { data, error } = await db.rpc('get_guild_rarities', base)
      if (error || !Array.isArray(data)) throw new Error('Rarities unavailable')
      return data.map((row) => row.rarity)
    }
  })
  // The source lists rarities by battle count. Use that order for the
  // two defaults and the game's difficulty order only for presentation.
  const common = defaultRarities(rarities.data ?? [])
  const options = activityOptions(rarities.data ?? [])
  const selected = picked ?? common
  const all =
    selected.length === 0 || options.every((r) => selected.includes(r))
  const args = {
    ...base,
    p_player_names: player ? [player] : undefined,
    p_roles: role ? [role] : undefined,
    p_meta_team: team || undefined,
    p_boss_name: boss || undefined,
    p_rarities: all ? undefined : options.filter((r) => selected.includes(r))
  }
  const activity = useQuery({
    queryKey: ['memberData', 'hourly', args],
    enabled: !rarities.isPending,
    staleTime: 120000,
    queryFn: async () => {
      const { data, error } = await db.rpc('get_hourly_activity', args)
      if (error || !Array.isArray(data)) throw new Error('Activity unavailable')
      return data
    },
    select: (rows) => buildHours(rows, offset)
  })
  function reset() {
    change(initialFilters)
    setPicked(null)
  }
  const changed = all
    ? options.length > common.length
    : selected.length !== common.length ||
      selected.some((r) => !common.includes(r))
  const secondary = [role, boss, team].filter(Boolean)
  const active = secondary.length + Number(!!player) + Number(changed)
  const teamName = (name: string) =>
    metaTeams.find((t) => t.team_name === name)?.display_name || name
  const bossName = (name: string) =>
    availableBosses.find((b) => b.boss_type === name)?.display_name || name
  const chosen = [
    role ? getRoleDisplayName(role as PlayerRole) : null,
    team && teamName(team),
    boss && bossName(boss)
  ].filter(Boolean)
  return (
    <>
      <div className="group/activity-filters">
        <FilterBar
          primaryFilters={
            <select
              className={select + ' flex-auto basis-32 max-[359px]:basis-24'}
              aria-label="Player"
              value={player}
              onChange={(e) => change({ ...filters, player: e.target.value })}
            >
              <option value="">All players</option>
              {players.map((p) => (
                <option key={p} value={p}>
                  {labelFor(p)}
                </option>
              ))}
            </select>
          }
          secondaryLabel="Filters"
          activeSecondaryCount={secondary.length}
          secondaryInlineOnWide
          secondaryFilters={
            <>
              <select
                className={select + ' flex-auto basis-28'}
                aria-label="Role"
                value={role}
                onChange={(e) => change({ ...filters, role: e.target.value })}
              >
                <option value="">All roles</option>
                {roles.map((r) => (
                  <option key={r} value={r}>
                    {getRoleDisplayName(r)}
                  </option>
                ))}
              </select>
              <select
                className={select + ' flex-auto basis-32'}
                aria-label="Team"
                value={team}
                onChange={(e) => change({ ...filters, team: e.target.value })}
              >
                <option value="">All teams</option>
                {metaTeams.map((t) => (
                  <option key={t.team_name} value={t.team_name}>
                    {t.display_name || t.team_name}
                  </option>
                ))}
              </select>
              <select
                className={select + ' flex-auto basis-40'}
                aria-label="Boss"
                value={boss}
                onChange={(e) => change({ ...filters, boss: e.target.value })}
              >
                <option value="">All bosses</option>
                {availableBosses.map((b) => (
                  <option key={b.boss_type} value={b.boss_type}>
                    {b.display_name}
                  </option>
                ))}
              </select>
            </>
          }
          activeCount={active}
          onReset={reset}
        >
          {chosen.length > 0 && (
            <p className="text-sm wrap-anywhere text-secondary-wh40k sm:hidden group-has-[button[aria-expanded=true]]/activity-filters:hidden">
              {chosen.join(' · ')}
            </p>
          )}
          {options.length > 1 && (
            <div
              role="group"
              aria-label="Battle rarities"
              className="flex flex-wrap gap-1 sm:gap-1.5 max-sm:[&_button]:grow"
            >
              <button
                type="button"
                className={button}
                onClick={() => setPicked([])}
                aria-pressed={all}
              >
                All<span className="max-sm:sr-only"> rarities</span>
              </button>
              {options.map((name) => (
                <button
                  type="button"
                  key={name}
                  className={button}
                  aria-pressed={!all && selected.includes(name)}
                  onClick={() => {
                    const next = all
                      ? [name]
                      : selected.includes(name)
                        ? selected.filter((r) => r !== name)
                        : [...selected, name]
                    setPicked(next)
                  }}
                >
                  {name}
                </button>
              ))}
            </div>
          )}
        </FilterBar>
      </div>
      {rarities.isError && (
        <div role="alert" className="flex flex-wrap items-center gap-2 text-sm">
          <span>
            {rarities.data
              ? 'Showing last known rarities.'
              : 'Rarity choices unavailable. Showing all rarities.'}
          </span>
          <button
            type="button"
            className={button}
            disabled={rarities.isFetching}
            onClick={() => void rarities.refetch()}
          >
            Retry rarities
          </button>
        </div>
      )}
      {activity.isError && (
        <div role="alert" className="flex flex-wrap items-center gap-2 text-sm">
          <span>
            {activity.data
              ? 'Showing the last activity report.'
              : 'Battle activity unavailable.'}
          </span>
          <button
            type="button"
            className={button}
            disabled={activity.isFetching}
            onClick={() => void activity.refetch()}
          >
            Retry activity
          </button>
        </div>
      )}
      {activity.isPending ? (
        <div
          role="status"
          className="rounded-xl border border-(--card-border) bg-(--card-bg) p-6 text-sm text-secondary-wh40k"
        >
          Loading battle activity…
        </div>
      ) : activity.data?.total ? (
        <ActivityProfile
          chart={activity.data}
          offset={offset}
          key={JSON.stringify([args, offset])}
        />
      ) : activity.data ? (
        <EmptyState title="No battles recorded">
          {active
            ? 'Try another filter or reset your selection.'
            : 'No battles have been recorded for this report.'}
        </EmptyState>
      ) : null}
    </>
  )
}

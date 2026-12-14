'use client'

import { useMemo, useState } from 'react'
import { Crown, RefreshCw, Users, Plus } from 'lucide-react'
import { EmptyState, PageHeader } from '@tacticus/ui-kit'
import {
  RAID_TEAMS,
  type RaidTeamHero,
  type RaidTeamDefinition
} from '@/app/lib/constants/guild-raid-teams'
import { formatRelativeTime } from '@/app/(dashboard)/guild-management/members/components/utils'
import { useHasMounted } from '@/app/lib/hooks/useHasMounted'
import { useMediaQuery } from '@/app/lib/hooks/useMediaQuery'
import { SavedCustomTeamsBar } from './components/SavedCustomTeamsBar'
import { CustomTeamBuilder } from './components/CustomTeamBuilder'
import { TeamPortrait } from './components/TeamPortrait'
import { GuildTeamsToolbar } from './GuildTeamsToolbar'
import { GuildTeamsRoster } from './GuildTeamsRoster'
import { useTeamRoster } from './hooks/useTeamRoster'
import type { GuildTeamsClientProps } from './guild-teams-shared'
import {
  defaultFilters,
  defaultOrder,
  indexMembers,
  teamRows
} from './team-rows'

const tierOrder = { core: 0, secondary: 1, tertiary: 2 }

export function GuildTeamsClient({
  guildCode,
  heroMappings,
  pageTitle,
  desktopMode = false
}: GuildTeamsClientProps) {
  const [teamId, setTeamId] = useState(RAID_TEAMS[0]?.id ?? 'custom')
  const [custom, setCustom] = useState<RaidTeamHero[]>([])
  const [selected, setSelected] = useState<Set<string> | null>(null)
  const [order, sort] = useState(defaultOrder)
  const [filters, filter] = useState(defaultFilters)
  const wide = useMediaQuery('(min-width: 1024px)')
  const mounted = useHasMounted()

  const team = useMemo<RaidTeamDefinition>(
    () =>
      RAID_TEAMS.find((t) => t.id === teamId) ?? {
        id: 'custom',
        name: 'Custom',
        heroes: custom
      },
    [custom, teamId]
  )
  const heroes = useMemo(
    () =>
      [...team.heroes].sort((a, b) => tierOrder[a.tier] - tierOrder[b.tier]),
    [team]
  )
  const { rows, busy, failed, refreshing, verification, tokens, refresh } =
    useTeamRoster(team, guildCode, desktopMode)
  const { members, lastChanged } = useMemo(
    () => indexMembers(rows ?? []),
    [rows]
  )
  const visible = useMemo(
    () => teamRows(members, heroes, selected, filters, order, tokens),
    [members, heroes, selected, filters, order, tokens]
  )
  const core = heroes.filter((h) => h.tier === 'core')
  const coverage = members.filter((member) =>
    core.every((h) => member.roster.get(h.unitId)?.stars != null)
  ).length

  function changeTeam(id: string) {
    if (teamId === id) return
    setTeamId(id)
    sort(defaultOrder)
    setSelected(null)
  }
  function edit(heroes: RaidTeamHero[]) {
    setCustom(heroes)
    const ids = new Set(heroes.map((hero) => hero.unitId))
    if (
      !ids.has(order.key) &&
      order.key !== 'name' &&
      order.key !== 'team_score'
    )
      sort(defaultOrder)
    if (selected) {
      const kept = new Set(Array.from(selected).filter((id) => ids.has(id)))
      setSelected(kept.size > 0 && kept.size < heroes.length ? kept : null)
    }
  }
  function score(ids: Set<string> | null) {
    setSelected(ids)
    sort({ key: 'team_score', direction: 'desc' })
  }
  const hasHeroes = heroes.length > 0
  return (
    <div className="min-w-0 space-y-(--kit-gap) text-primary-wh40k">
      <PageHeader
        title={pageTitle}
        description={
          desktopMode ? (
            <>
              Refresh reads the imported roster. Use{' '}
              <a
                href="/desktop/connect"
                className="underline underline-offset-4"
              >
                API access and sync
              </a>{' '}
              to import changes. Custom teams last for this visit.
            </>
          ) : undefined
        }
        meta={
          hasHeroes && (
            <button
              type="button"
              onClick={refresh}
              disabled={busy || refreshing}
              title="Refresh roster data"
              className="ml-auto inline-flex min-h-11 items-center gap-1.5 rounded-lg px-2 text-sm font-semibold text-secondary-wh40k enabled:hover:text-primary-wh40k enabled:hover:inset-ring-1 disabled:opacity-60"
            >
              <RefreshCw
                aria-hidden
                className={
                  'size-4 ' + (refreshing ? 'motion-safe:animate-spin' : '')
                }
              />
              Refresh
            </button>
          )
        }
      />
      {wide ? (
        <div
          role="group"
          aria-label="Raid team"
          className="flex min-w-0 flex-wrap gap-1 rounded-xl border border-(--card-border) bg-(--surface-well) p-1"
        >
          {[...RAID_TEAMS, { id: 'custom', name: 'Custom', heroes: [] }].map(
            (item) => {
              const lead = item.heroes[0]
              return (
                <button
                  type="button"
                  key={item.id}
                  onClick={() => changeTeam(item.id)}
                  aria-pressed={teamId === item.id}
                  className="inline-flex min-h-11 min-w-0 grow items-center justify-center gap-1.5 rounded-lg border border-transparent px-2 py-1 text-sm font-semibold text-secondary-wh40k hover:text-primary-wh40k hover:inset-ring-1 aria-pressed:border-[color-mix(in_srgb,var(--accent)_45%,var(--card-border))] aria-pressed:bg-(--card-bg) aria-pressed:text-primary-wh40k aria-pressed:shadow-[inset_0_-2px_0_var(--accent)]"
                >
                  {lead ? (
                    <TeamPortrait
                      unitId={lead.unitId}
                      name={lead.displayName}
                      className="size-8 rounded-full!"
                    />
                  ) : (
                    <Plus aria-hidden className="size-4" />
                  )}
                  {item.name}
                </button>
              )
            }
          )}
        </div>
      ) : (
        <div className="flex min-w-0 items-center gap-2">
          {team.heroes[0] && (
            <TeamPortrait
              unitId={team.heroes[0].unitId}
              name={team.heroes[0].displayName}
              icon={heroMappings[team.heroes[0].unitId]?.web_icon_url}
              className="size-11"
            />
          )}
          <select
            className="min-h-11 min-w-0 flex-1 rounded-lg border border-(--card-border) bg-(--dropdown-bg-solid) px-3 text-sm font-semibold"
            aria-label="Raid team"
            value={teamId}
            onChange={(e) => changeTeam(e.currentTarget.value)}
          >
            {RAID_TEAMS.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
            <option value="custom">Custom</option>
          </select>
          {teamId !== 'custom' && (
            <button
              type="button"
              className="inline-flex min-h-11 items-center gap-1 rounded-lg border border-(--card-border) px-2 text-sm font-semibold hover:text-primary-wh40k hover:inset-ring-1"
              onClick={() => changeTeam('custom')}
            >
              <Plus className="size-4" aria-hidden />
              Custom
            </button>
          )}
        </div>
      )}
      {teamId === 'custom' && (
        <>
          <CustomTeamBuilder
            customHeroes={custom}
            onHeroesChange={edit}
            heroMappings={heroMappings}
          />
          {!desktopMode && (
            <SavedCustomTeamsBar
              customHeroes={custom}
              onLoad={(heroes) => {
                setCustom(heroes)
                setSelected(null)
                sort(defaultOrder)
              }}
              heroMappings={heroMappings}
            />
          )}
        </>
      )}
      {hasHeroes && (
        <>
          {failed && (
            <div
              role="alert"
              className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-(--card-border) bg-(--card-bg) p-2.5 text-sm"
            >
              <span>
                {rows
                  ? 'Refresh failed. Showing the last successful roster.'
                  : 'Couldn’t load this team’s roster.'}
              </span>
              <button
                type="button"
                onClick={refresh}
                disabled={busy || refreshing}
                className="min-h-11 rounded-lg border border-(--card-border) px-3 font-semibold hover:bg-(--hover-bg)"
              >
                Retry roster
              </button>
            </div>
          )}
          {busy ? (
            <p
              role="status"
              className="rounded-xl border border-(--card-border) bg-(--card-bg) p-(--kit-pad) text-sm text-secondary-wh40k"
            >
              Loading {team.name} roster…
            </p>
          ) : (
            rows && (
              <>
                {members.length > 0 ? (
                  <>
                    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-xs tabular-nums text-secondary-wh40k">
                      {core.length > 0 && (
                        <span>
                          <strong className="text-sm text-primary-wh40k">
                            {coverage}/{members.length}
                          </strong>{' '}
                          with data for all {core.length} core{' '}
                          {core.length === 1 ? 'hero' : 'heroes'}
                        </span>
                      )}
                      <span className="flex flex-wrap gap-x-4 gap-y-1">
                        {lastChanged && mounted && (
                          <span title={new Date(lastChanged).toLocaleString()}>
                            Last change {formatRelativeTime(lastChanged)}
                          </span>
                        )}
                        {!desktopMode && (
                          <span
                            title={
                              verification?.oldestVerifiedAt && mounted
                                ? 'Oldest complete check ' +
                                  new Date(
                                    verification.oldestVerifiedAt
                                  ).toLocaleString()
                                : undefined
                            }
                          >
                            {verification
                              ? verification.fresh +
                                '/' +
                                verification.total +
                                ' verified in the last 6h'
                              : 'Roster verification unavailable'}
                          </span>
                        )}
                      </span>
                    </div>
                    <GuildTeamsToolbar
                      key={'controls-' + teamId}
                      heroes={heroes}
                      catalog={heroMappings}
                      selected={selected}
                      score={score}
                      matching={visible.length}
                      total={members.length}
                      filters={filters}
                      filter={filter}
                      order={order}
                      sort={sort}
                    />
                    {visible.length ? (
                      <GuildTeamsRoster
                        key={'roster-' + teamId}
                        wide={wide}
                        guild={guildCode}
                        local={desktopMode}
                        rows={visible}
                        heroes={heroes}
                        catalog={heroMappings}
                        selected={selected}
                        order={order}
                        sort={sort}
                      />
                    ) : (
                      <EmptyState
                        title="No matching members"
                        size="sm"
                        icon={Users}
                      >
                        Change the search or clear the filters to see the rest
                        of the roster.
                      </EmptyState>
                    )}
                    <details className="rounded-xl border border-(--card-border) bg-(--card-bg) px-3 text-sm">
                      <summary className="cursor-pointer rounded-lg py-3 font-semibold">
                        Reading team scores
                      </summary>
                      <p className="pb-2 text-secondary-wh40k">
                        Scores combine progression, rank and ability levels.
                        Core heroes count in full, secondary heroes count half
                        and tertiary heroes count one third. Each unreported
                        hero included in the score subtracts one point. No
                        reported characters means there’s no roster to compare.
                      </p>
                      <p className="pb-3 text-secondary-wh40k">
                        L is level, A is active ability and P is passive
                        ability. A dash means the value was unavailable.{' '}
                        {!desktopMode &&
                          'Tokens and bombs reflect the most recent availability check.'}
                      </p>
                    </details>
                  </>
                ) : (
                  <EmptyState title="No roster data" size="sm" icon={Users}>
                    {desktopMode
                      ? 'Import your roster to compare teams.'
                      : 'No roster entries were returned for this team. Try another team or refresh.'}
                  </EmptyState>
                )}
              </>
            )
          )}
        </>
      )}
      <footer className="flex min-w-0 flex-wrap items-center justify-between gap-2 border-t border-(--card-border) px-1 py-3 text-sm text-secondary-wh40k">
        <span className="inline-flex items-center gap-2">
          <Crown aria-hidden className="size-4 shrink-0" />
          Support Tani with the developer referral code
        </span>
        <code className="select-all rounded-md border border-(--card-border) bg-(--card-bg) px-2 py-1 font-semibold text-primary-wh40k">
          PAD-19-MOP
        </code>
      </footer>
    </div>
  )
}

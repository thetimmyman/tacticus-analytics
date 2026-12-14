'use client'

import { useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { ArrowUpRight, Columns2 } from 'lucide-react'
import { Button, EmptyState, Panel } from '@tacticus/ui-kit'
import { dbClient } from '@/app/lib/db/client'
import { BossLink } from '@/app/components/ui/BossLink'
import { useGuildLeaderboardContext } from '@/app/(dashboard)/leaderboards/hooks/useGuildLeaderboardContext'
import type { HeroMapping } from '../utils/hero-mapping'
import {
  guildEncounters,
  guildMeasures,
  matchGuildEncounters,
  normalizeMetaAnalysisRows,
  type GuildEncounter,
  type GuildLineup,
  type GuildMeasure,
  type MetaAnalysisEntry
} from '../utils/guild-results'
import { AtlasLineup } from './AtlasLineup'
import { GuildLineupComparison, resultNumber } from './GuildLineupComparison'

export { normalizeMetaAnalysisRows }
export type { MetaAnalysisEntry }

type Mappings = Map<string, HeroMapping>
type Scope = { guildCode: string; season: string; heroMappings: Mappings }
const noMappings: Mappings = new Map()

export async function fetchGuildMetaAnalysis(
  guildCode: string,
  season: string
) {
  // Keep the membership check in the signed-in client. The season response
  // includes every eligible encounter, so filters need no extra requests.
  const { data, error } = await dbClient().rpc('get_guild_meta_analysis', {
    p_guild_code: guildCode,
    p_season: season,
    p_boss_name: undefined
  })
  if (error) throw new Error(error.message)
  if (!Array.isArray(data)) throw new Error('Incomplete guild results')
  return normalizeMetaAnalysisRows(data)
}

export default function MyGuildTab({
  guildCode,
  season: chosenSeason,
  heroMappings = noMappings
}: {
  guildCode: string
  season?: string
  heroMappings?: Mappings
}) {
  const context = useGuildLeaderboardContext(guildCode)
  const season = chosenSeason || context.data?.season || ''
  const results = useQuery({
    queryKey: ['meta-atlas', 'guild-results', guildCode, season],
    queryFn: () => fetchGuildMetaAnalysis(guildCode, season),
    enabled: Boolean(guildCode && season),
    staleTime: 5 * 60 * 1000,
    retry: false
  })
  if (!guildCode)
    return (
      <EmptyState title="No guild linked">
        Join a guild to see your guild’s lineups.
      </EmptyState>
    )
  const error = season ? results.error : context.error
  if (error) {
    const denied = error.message.includes('Access denied')
    return (
      <div
        role="alert"
        className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-(--card-border) bg-(--card-bg) p-(--kit-pad) text-sm text-primary-wh40k"
      >
        <p className="min-w-0 flex-1 basis-60">
          {denied
            ? 'Only a current member of this guild can see its results. Check your linked guild.'
            : 'Couldn’t load the guild results. Try again.'}
        </p>
        <Button
          variant="outline"
          className="min-h-11 text-sm"
          disabled={season ? results.isFetching : context.isFetching}
          onClick={() => {
            if (season) void results.refetch()
            else void context.refetch()
          }}
        >
          Retry guild results
        </Button>
      </div>
    )
  }
  if (!results.data)
    return (
      <p role="status" className="py-3 text-sm text-secondary-wh40k">
        Loading guild lineups{season ? ' for Season ' + season : ''}…
      </p>
    )
  const guild = context.data?.guildDisplayName || 'Your guild'
  if (!results.data.length)
    return (
      <EmptyState title="No qualifying lineups">
        {guild} has no results with at least three battles for the same lineup
        and encounter in Season {season}. Try another season.
      </EmptyState>
    )
  return (
    <GuildResults
      key={JSON.stringify([guildCode, season])}
      entries={results.data}
      guild={guild}
      guildCode={guildCode}
      season={season}
      heroMappings={heroMappings}
    />
  )
}

const metricLabels = {
  avgDamage: 'Average',
  maxDamage: 'Highest',
  battleCount: 'Battles',
  winRate: 'Finish rate',
  consistency: 'Variation'
} as const
const measures = Object.keys(metricLabels) as (keyof typeof metricLabels)[]

function GuildRow({
  row,
  measure,
  peak,
  heroMappings
}: {
  row: GuildLineup
  measure: GuildMeasure
  peak: number
  heroMappings: Mappings
}) {
  const value = row[measure]
  return (
    <li className="grid min-w-0 items-center gap-x-4 gap-y-2.5 bg-(--card-bg) p-(--kit-pad) text-sm text-primary-wh40k xl:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)]">
      <div className="grid min-w-0 gap-1.5">
        <AtlasLineup
          rec={{ team_composition: row.composition }}
          heroMappings={heroMappings}
          label={row.rank ? 'Rank ' + row.rank + ' lineup' : 'Unranked lineup'}
        />
        {row.categories.length > 0 && (
          <p className="text-xs font-semibold wrap-anywhere text-(--accent)">
            {row.categories.join(' · ')}
          </p>
        )}
      </div>
      <div className="grid min-w-0 gap-2">
        <dl className="grid min-w-0 grid-cols-3 gap-x-1.5 gap-y-2 sm:grid-cols-[0.55fr_repeat(5,minmax(0,1fr))]">
          <div>
            <dt className="text-xs">Rank</dt>
            <dd className="mt-0.5 font-bold tabular-nums">
              {row.rank ? '#' + row.rank : '—'}
            </dd>
          </div>
          {measures.map((key) => (
            <div
              key={key}
              className={
                'min-w-0 ' +
                (measure === key ? 'font-bold text-(--accent)' : 'font-medium')
              }
            >
              <dt className="text-xs">{metricLabels[key]}</dt>
              <dd className="mt-0.5 tabular-nums wrap-anywhere">
                {resultNumber(
                  row[key],
                  key === 'winRate' || key === 'consistency'
                )}
              </dd>
            </div>
          ))}
        </dl>
        {value != null && peak > 0 && (
          <div aria-hidden className="h-1.5 rounded-full bg-(--hover-bg)">
            <div
              className="h-full rounded-full bg-(--accent)"
              style={{ width: (value / peak) * 100 + '%' }}
            />
          </div>
        )}
      </div>
    </li>
  )
}
const field =
  'min-h-11 min-w-0 w-full rounded-lg border border-(--card-border) bg-(--bg-secondary) px-2.5 text-base font-medium text-primary-wh40k sm:text-sm'

function GuildResults({
  entries,
  guild,
  guildCode,
  season,
  heroMappings
}: Scope & { entries: MetaAnalysisEntry[]; guild: string }) {
  const [measure, setMeasure] = useState<GuildMeasure>('avgDamage')
  const [query, setQuery] = useState('')
  const [encounter, setEncounter] = useState('all')
  const [comparison, setComparison] = useState<GuildEncounter | null>(null)
  const groups = useMemo(
    () => guildEncounters(entries, heroMappings, measure),
    [entries, heroMappings, measure]
  )
  const selection = groups.some((group) => group.id === encounter)
    ? encounter
    : 'all'
  const visible = matchGuildEncounters(groups, selection, query)
  const variants = visible.flatMap((fight) => fight.rows)
  const battles = variants.every((row) => row.battleCount != null)
    ? variants.reduce((sum, row) => sum + (row.battleCount ?? 0), 0)
    : null
  const hasFilter = Boolean(query || selection !== 'all')
  const showAll = () => {
    setQuery('')
    setEncounter('all')
  }
  return (
    <div className="grid min-w-0 gap-(--kit-gap)">
      <Panel
        headingLevel={2}
        title={guild + ' · Season ' + season}
        meta={
          <span role="status">
            {visible.length} {visible.length === 1 ? 'encounter' : 'encounters'}{' '}
            · {hasFilter ? variants.length + ' of ' : ''}
            {entries.length} {entries.length === 1 ? 'lineup' : 'lineups'}
            {battles != null ? ' · ' + resultNumber(battles) + ' battles' : ''}
          </span>
        }
      >
        <div className="grid min-w-0 grid-cols-2 gap-2 text-sm font-medium text-primary-wh40k lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)_minmax(10rem,0.75fr)]">
          <label className="grid min-w-0 gap-1 col-span-2 lg:col-auto">
            Search lineups
            <input
              className={field + ' placeholder:text-secondary-wh40k'}
              type="search"
              value={query}
              placeholder="Hero, machine or boss"
              onChange={(e) => setQuery(e.target.value)}
            />
          </label>
          <label className="grid min-w-0 gap-1">
            Encounter
            <select
              className={
                field +
                ' cursor-pointer max-sm:text-sm max-sm:[--select-arrow-space:1.5rem] max-sm:[background-size:16px_16px] max-sm:[background-position:right_4px_center]'
              }
              value={selection}
              onChange={(e) => setEncounter(e.target.value)}
            >
              <option value="all">All fights</option>
              {groups.map((group) => (
                <option key={group.id} value={group.id}>
                  {group.title} · {group.label}
                </option>
              ))}
            </select>
          </label>
          <label className="grid min-w-0 gap-1">
            Rank by
            <select
              className={
                field +
                ' cursor-pointer max-sm:text-sm max-sm:[--select-arrow-space:1.5rem] max-sm:[background-size:16px_16px] max-sm:[background-position:right_4px_center]'
              }
              value={measure}
              onChange={(e) => setMeasure(e.target.value as GuildMeasure)}
            >
              {Object.entries(guildMeasures).map(([key, label]) => (
                <option key={key} value={key}>
                  {label}
                </option>
              ))}
            </select>
          </label>
        </div>
        <div className="relative mt-1 -mb-2 text-sm">
          <details>
            <summary className="min-h-11 cursor-pointer py-3 pr-32 font-medium text-(--accent) hover:underline">
              Ranking guide
            </summary>
            <div className="grid gap-2 pb-3 text-secondary-wh40k lg:grid-cols-2 lg:gap-6">
              <p>
                Each lineup needs three battles with positive damage in this
                encounter. Different unit details can put the same heroes in
                separate rows. All stages count together. Bombs are excluded.
              </p>
              <p>
                Finish rate counts battles that ended with zero boss health.
                Variation is the standard deviation divided by average damage.
                Lower variation ranks first. Bars show the selected value
                against the highest in each encounter. Search keeps original
                ranks.
              </p>
            </div>
          </details>
          {hasFilter && (
            <Button
              variant="outline"
              className="absolute right-0 top-0 min-h-11 px-2 text-sm"
              onClick={showAll}
            >
              Reset filters
            </Button>
          )}
        </div>
      </Panel>
      {!variants.length && (
        <EmptyState title="No matching lineups">
          Try a different unit or reset the filters to see every encounter.
        </EmptyState>
      )}
      {visible.map((group) => (
        <Panel
          key={group.id}
          flush
          aria-label={group.title + ' · ' + group.label}
        >
          <header className="flex min-w-0 items-center justify-between gap-1.5 border-b border-(--card-border) px-(--kit-pad) py-1.5 sm:py-2">
            <div className="min-w-0">
              <h3 className="text-sm font-semibold text-(--accent) sm:text-base">
                <BossLink
                  className="inline-flex min-h-11 min-w-0 items-center gap-1 wrap-anywhere"
                  guild={guildCode}
                  season={season}
                  bossName={group.bossName}
                >
                  <span className="flex min-w-0 flex-col gap-0.5">
                    <span>
                      {group.title} · {group.label}{' '}
                      <ArrowUpRight
                        className="inline size-4 align-middle"
                        aria-hidden
                      />
                    </span>
                    <span
                      aria-hidden
                      className="text-xs font-normal text-secondary-wh40k"
                    >
                      {group.rows.length === group.total
                        ? group.total
                        : group.rows.length + ' of ' + group.total}{' '}
                      {group.total === 1 ? 'lineup' : 'lineups'} ·{' '}
                      {metricLabels[measure]}{' '}
                      {measure === 'consistency'
                        ? 'low to high'
                        : 'high to low'}
                    </span>
                  </span>
                </BossLink>
              </h3>
              <p className="sr-only">
                {group.rows.length}{' '}
                {group.rows.length === 1 ? 'lineup' : 'lineups'} by{' '}
                {metricLabels[measure]}{' '}
                {measure === 'consistency' ? 'low to high' : 'high to low'}
              </p>
            </div>
            {group.rows.length >= 2 && (
              <Button
                variant="outline"
                className="min-h-11 shrink-0 gap-2 px-2 text-sm sm:px-4"
                onClick={() => setComparison(group)}
              >
                <Columns2 className="size-4 max-[350px]:hidden" aria-hidden />
                Compare
                <span className="sr-only">
                  {' '}
                  {group.title} · {group.label} lineups
                </span>
              </Button>
            )}
          </header>
          <ol
            aria-label={group.title + ' · ' + group.label + ' lineups'}
            className="grid min-w-0 gap-px bg-(--card-border)"
          >
            {group.rows.map((row) => (
              <GuildRow
                row={row}
                key={row.id}
                measure={measure}
                peak={group.peak}
                heroMappings={heroMappings}
              />
            ))}
          </ol>
        </Panel>
      ))}
      {comparison && (
        <GuildLineupComparison
          fight={comparison}
          season={season}
          heroMappings={heroMappings}
          close={() => setComparison(null)}
        />
      )}
    </div>
  )
}

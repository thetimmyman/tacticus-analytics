'use client'

import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { UserRoundSearch } from 'lucide-react'
import { Button, EmptyState, Panel } from '@tacticus/ui-kit'
import { type PerformanceReport } from '@/app/lib/meta/performance-comparison'
import type { HeroMapping } from '../utils/hero-mapping'
import { PerformanceGapSummary } from './PerformanceGapCard'

interface PersonalBenchmarksSectionProps {
  guildCode: string
  season: string
  userDisplayName?: string
  heroMappings: Map<string, HeroMapping>
}

class ComparisonAccessError extends Error {}

export function PersonalBenchmarksSection(
  props: PersonalBenchmarksSectionProps
) {
  return (
    <PlayerComparison
      key={JSON.stringify([props.guildCode, props.userDisplayName])}
      {...props}
    />
  )
}

function PlayerComparison({
  guildCode,
  season,
  userDisplayName = '',
  heroMappings
}: PersonalBenchmarksSectionProps) {
  const ownName = userDisplayName.trim()
  const [name, setName] = useState(ownName)
  const [draft, setDraft] = useState(ownName)
  const { data, isFetching, error, refetch } = useQuery({
    queryKey: ['meta-atlas', 'performance', guildCode, season, name],
    enabled: Boolean(guildCode && season && name),
    retry: false,
    gcTime: 0,
    queryFn: async ({ signal }): Promise<PerformanceReport> => {
      const query = new URLSearchParams({
        player_name: name,
        guild_code: guildCode,
        season
      })
      const response = await fetch('/api/meta/performance-gaps?' + query, {
        signal
      })
      if (response.status === 403 || response.status === 401)
        throw new ComparisonAccessError()
      if (!response.ok) throw new Error('Comparison unavailable')
      const result: PerformanceReport = await response.json()
      if (
        result.player_name !== name ||
        result.guild_code !== guildCode ||
        result.season !== season ||
        !Array.isArray(result.all_teams) ||
        result.summary?.teams_with_meta_data !== result.all_teams.length ||
        !Number.isFinite(result.summary.teams_analyzed)
      )
        throw new Error('Incomplete comparison')
      return result
    }
  })
  if (!guildCode)
    return (
      <EmptyState title="Join a guild to compare lineups">
        Player results are limited to your guild. Best Teams and Trends are
        available without a guild.
      </EmptyState>
    )
  const choose = (next: string) => {
    if (!next) return
    setDraft(next)
    if (next === name) {
      if (!isFetching) void refetch()
    } else setName(next)
  }
  return (
    <div className="grid min-w-0 gap-(--kit-gap)">
      <Panel as="div">
        <form
          className="flex min-w-0 flex-wrap items-end gap-2"
          onSubmit={(e) => {
            e.preventDefault()
            choose(draft.trim())
          }}
        >
          <label className="flex min-w-0 flex-auto basis-40 flex-col gap-1 text-sm font-medium text-primary-wh40k sm:flex-row sm:items-center sm:gap-3">
            <span className="shrink-0">Guild player</span>
            <input
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              type="text"
              autoComplete="off"
              spellCheck={false}
              placeholder="Exact player name"
              className="min-h-11 min-w-0 grow rounded-lg border border-(--card-border) bg-(--input-bg) px-3 text-base placeholder:text-secondary-wh40k sm:text-sm"
            />
          </label>
          <Button
            type="submit"
            disabled={!draft.trim() || (isFetching && name === draft.trim())}
            className="min-h-11 gap-2 text-sm"
          >
            <UserRoundSearch aria-hidden className="size-4" />
            Analyze
          </Button>
          {ownName && (draft !== ownName || name !== ownName) && (
            <Button
              type="button"
              className="min-h-11 text-sm"
              variant="outline"
              onClick={() => choose(ownName)}
            >
              My results
            </Button>
          )}
        </form>
      </Panel>
      {!name ? (
        <EmptyState title="Compare a guild player">
          Enter a player’s exact name to see their lineup averages beside the
          same fights in Season {season}.
        </EmptyState>
      ) : error ? (
        <div
          role="alert"
          className="flex min-w-0 flex-wrap items-center justify-between gap-2 rounded-xl border border-(--card-border) bg-(--card-bg) p-(--kit-pad) text-sm text-primary-wh40k"
        >
          <span className="min-w-0 flex-1 basis-60 wrap-anywhere">
            {error instanceof ComparisonAccessError
              ? 'Check your sign-in and guild access to compare player lineups.'
              : 'Couldn’t load results for ' +
                name +
                ' in Season ' +
                season +
                '.'}
          </span>
          <Button
            variant="outline"
            className="min-h-11 text-sm"
            onClick={() => void refetch()}
            disabled={isFetching}
          >
            {isFetching ? 'Retrying…' : 'Retry comparison'}
          </Button>
        </div>
      ) : !data ? (
        <p
          role="status"
          className="py-3 text-sm text-secondary-wh40k wrap-anywhere"
        >
          Comparing {name} in Season {season}…
        </p>
      ) : (
        <>
          {isFetching && (
            <p role="status" className="text-sm text-secondary-wh40k">
              Updating comparison…
            </p>
          )}
          <PerformanceGapSummary
            key={JSON.stringify([season, name])}
            report={data}
            heroMappings={heroMappings}
          />
        </>
      )}
    </div>
  )
}

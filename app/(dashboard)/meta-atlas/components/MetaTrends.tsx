'use client'

import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Button, EmptyState, Panel, SegmentedToggle } from '@tacticus/ui-kit'
import {
  type TrendMetric,
  type TrendsResponse
} from '@/app/lib/meta/season-trends'
import type { HeroMapping } from '../utils/hero-mapping'
import { TrendRows, SampleLineups } from './TrendingTeams'

interface MetaTrendsProps {
  currentSeason: string
  previousSeason: string
  heroMappings: Map<string, HeroMapping>
  stage: string
  stages: string[]
  onStageChange: (stage: string) => void
}

export function MetaTrends({
  currentSeason,
  previousSeason,
  stage,
  stages,
  onStageChange,
  heroMappings
}: MetaTrendsProps) {
  const [metric, setMetric] = useState<TrendMetric>('damage')
  const { data, isLoading, isError, refetch, isFetching } = useQuery({
    queryKey: ['meta-atlas', 'trends', currentSeason, previousSeason, stage],
    staleTime: 5 * 60 * 1000,
    retry: false,
    queryFn: async ({ signal }): Promise<TrendsResponse> => {
      const params = new URLSearchParams({
        current_season: currentSeason,
        previous_season: previousSeason,
        min_attacks: '30'
      })
      if (stage !== 'all') params.set('rarity_set', stage)
      const res = await fetch('/api/meta/trends?' + params, { signal })
      if (!res.ok) throw new Error('Season comparison unavailable')
      const result: TrendsResponse = await res.json()
      if (!Array.isArray(result.trends) || !Array.isArray(result.off_meta_gems))
        throw new Error('Incomplete season comparison')
      return result
    }
  })
  const retry = (
    <Button
      variant="outline"
      className="min-h-11 gap-2 text-sm"
      disabled={isFetching}
      onClick={() => void refetch()}
    >
      {isFetching ? 'Retrying…' : 'Retry comparison'}
    </Button>
  )

  return (
    <div className="grid min-w-0 gap-(--kit-gap)">
      <Panel
        flush
        title={`Season ${currentSeason} vs ${previousSeason}`}
        headingLevel={2}
        meta={
          Number(currentSeason) - Number(previousSeason) > 1
            ? `Season ${previousSeason} is the closest earlier season with records.`
            : 'All guilds · At least 30 attacks per lineup and encounter'
        }
        actions={
          <div className="flex w-full flex-wrap items-center gap-1.5 sm:w-auto">
            <label className="flex min-w-0 grow items-center gap-2 text-sm font-medium">
              Stage
              <select
                value={stage}
                onChange={(event) => onStageChange(event.target.value)}
                className="min-h-11 flex-1 rounded-lg border border-(--card-border) bg-(--dropdown-bg-solid) pl-3 text-sm text-primary-wh40k"
              >
                <option value="all">All stages</option>
                {stages.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </label>
            <SegmentedToggle<TrendMetric>
              label="Comparison metric"
              options={[
                { value: 'damage', label: 'Average P90' },
                { value: 'usage', label: 'Attacks' }
              ]}
              value={metric}
              onChange={setMetric}
              className="min-w-[12rem] grow [&>button]:min-h-11 [&>button]:flex-1 [&>button]:whitespace-nowrap"
            />
          </div>
        }
      >
        <details className="border-b border-(--card-border) px-(--kit-pad) text-sm">
          <summary className="min-h-11 cursor-pointer py-3 font-medium text-(--accent)">
            How to read these changes
          </summary>
          <div className="max-w-prose space-y-2 pb-3 leading-relaxed text-secondary-wh40k">
            <p>
              Each result covers one lineup in one encounter with at least 30
              attacks. P90 is the damage reached or exceeded by about 1 in 10
              attacks. We average those P90 values equally across results and
              add up their attacks.
            </p>
            <p>
              The list starts with the biggest percentage gain. Gaps mean a
              season has no qualifying result for that category. Different
              bosses, lineups or players can move the average.
            </p>
          </div>
        </details>
        {isError && (
          <div
            role="alert"
            className="flex flex-wrap items-center justify-between gap-2 p-(--kit-pad) text-sm"
          >
            {data
              ? 'Couldn’t refresh the comparison. Showing the last results.'
              : 'Couldn’t load the season comparison.'}
            {retry}
          </div>
        )}
        {isLoading ? (
          <p role="status" className="p-(--kit-pad) text-sm">
            Comparing seasons…
          </p>
        ) : (
          data &&
          (data.trends.length ? (
            <TrendRows data={data} metric={metric} />
          ) : (
            <EmptyState title="No qualifying categories">
              {stage !== 'all'
                ? 'Try all stages or another season.'
                : 'Choose another season to compare lineups with at least 30 attacks.'}
            </EmptyState>
          ))
        )}
      </Panel>
      {data && (
        <Panel
          title={`Smaller samples in season ${currentSeason}`}
          headingLevel={2}
          flush
          meta="10–49 attacks per result · Treat these as ideas to try"
        >
          {data.off_meta_unavailable ? (
            <div className="flex flex-wrap items-center justify-between gap-2 p-(--kit-pad) text-sm">
              <span role="status">Smaller samples couldn’t load.</span>
              {!isError && retry}
            </div>
          ) : data.off_meta_gems.length ? (
            <SampleLineups
              gems={data.off_meta_gems}
              season={currentSeason}
              heroMappings={heroMappings}
            />
          ) : (
            <p className="p-(--kit-pad) text-sm text-secondary-wh40k">
              No smaller samples for this selection.
            </p>
          )}
        </Panel>
      )}
    </div>
  )
}

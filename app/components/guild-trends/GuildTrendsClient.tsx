'use client'

import { EmptyState, PageHeader, SegmentedToggle } from '@tacticus/ui-kit'
import { useId, useMemo, useState } from 'react'
import {
  useGuildTrendsBatch,
  useGuildVsClusterBossPerformance
} from '@/app/lib/hooks/queries'
import type { GuildTrendsRow } from '@/app/lib/calculations/experimental/guild-trends'
import type { GuildVsClusterBossRow } from '@/app/lib/calculations/experimental/guild-vs-cluster'
import { GuildSeasonTable } from './GuildSeasonTable'
import { PlayerSeasonRankingHeatmap } from './PlayerSeasonRankingHeatmap'
import { TrendChartCard } from './TrendChartCard'
import { BossComparison } from './BossComparison'
import { ReportStatus } from './ReportStatus'
type View = 'seasons' | 'players' | 'bosses'

interface GuildTrendsClientProps {
  guildCode: string
  clusterCode: string
  latestSeason: string
  initialTrends?: GuildTrendsRow[]
  initialBosses?: GuildVsClusterBossRow[]
}

export function GuildTrendsClient({
  guildCode,
  clusterCode,
  latestSeason,
  initialTrends,
  initialBosses
}: GuildTrendsClientProps) {
  const seasons = useMemo(() => {
    const latest = parseInt(latestSeason, 10)
    if (isNaN(latest)) return []
    return Array.from({ length: 10 }, (_, i) => String(latest - i))
  }, [latestSeason])

  const id = useId()
  const [selected, setSelected] = useState<View>('seasons')
  const [showPlayers, setShowPlayers] = useState(false)
  const hasCluster = !!clusterCode
  const view = !hasCluster && selected === 'bosses' ? 'seasons' : selected
  const trends = useGuildTrendsBatch(guildCode, seasons, {
    enabled: !!guildCode && seasons.length > 0,
    initialData: initialTrends
  })
  const bosses = useGuildVsClusterBossPerformance(guildCode, latestSeason, {
    enabled: hasCluster && !!guildCode && view === 'bosses',
    initialData: initialBosses
  })
  const options: View[] = hasCluster
    ? ['seasons', 'players', 'bosses']
    : ['seasons', 'players']
  const tab = (name: View) => ({
    id: id + '-' + name + '-panel',
    'aria-labelledby': id + '-' + name,
    role: 'tabpanel',
    hidden: view !== name
  })
  const labels = { seasons: 'Seasons', players: 'Players', bosses: 'Bosses' }
  const data = trends.data ?? []
  if (!guildCode)
    return (
      <div className="space-y-(--kit-gap)">
        <PageHeader title="Guild trends" />
        <EmptyState title="No guild selected">
          Join a guild to compare its raid seasons.
        </EmptyState>
      </div>
    )
  return (
    <div className="min-w-0 space-y-(--kit-gap) text-primary-wh40k">
      <PageHeader
        title="Guild trends"
        description={
          view === 'seasons'
            ? 'Up to 10 seasons · Season ' + latestSeason + ' may be incomplete'
            : view === 'players'
              ? 'Completed seasons · Through S' + seasons[1]
              : 'Season ' + latestSeason + ' · Compared with your cluster'
        }
        actions={
          <SegmentedToggle<View>
            semantics="tab"
            label="Guild report"
            idPrefix={id}
            options={options.map((value) => ({
              value,
              label: labels[value],
              controls: tab(value).id
            }))}
            className="no-transition w-full [&_button]:min-h-11 [&_button]:whitespace-nowrap [&_button]:px-2 [&_button]:text-sm sm:w-auto sm:[&_button]:px-4"
            value={view}
            onChange={(name) => {
              setSelected(name)
              if (name === 'players') setShowPlayers(true)
            }}
          />
        }
      />
      <div {...tab('seasons')} className="space-y-(--kit-gap)">
        <ReportStatus query={trends} name="Season history" />
        {data.length ? (
          <>
            <TrendChartCard
              key={guildCode + latestSeason}
              data={data}
              latestSeason={latestSeason}
              hasCluster={hasCluster}
            />
            <GuildSeasonTable data={data} hasCluster={hasCluster} />
          </>
        ) : trends.isSuccess ? (
          <EmptyState title="No qualifying battles">
            Season history starts with a qualifying Legendary or Mythic boss
            hit. Player rankings are available separately.
          </EmptyState>
        ) : null}
      </div>
      <div {...tab('players')}>
        {showPlayers && (
          <PlayerSeasonRankingHeatmap
            key={guildCode + latestSeason}
            guildCode={guildCode}
            latestSeason={latestSeason}
          />
        )}
      </div>
      {hasCluster && (
        <div {...tab('bosses')} className="space-y-(--kit-gap)">
          <ReportStatus query={bosses} name="Boss comparison" />
          {bosses.data && (
            <BossComparison data={bosses.data} season={latestSeason} />
          )}
        </div>
      )}
    </div>
  )
}

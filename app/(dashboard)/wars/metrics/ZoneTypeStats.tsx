'use client'

import { useState } from 'react'
import { Panel, Skeleton } from '@tacticus/ui-kit'
import { zoneDisplayName } from '@/app/lib/war/war-naming'
import { useMapStats } from '../_hooks/useMapStats'
import ZoneStatsGrid from '../_components/ZoneStatsGrid'
import { selectStyle } from '../_components/MetricSearch'
import { WarReadNotice } from '../_components/WarReadNotice'

export default function ZoneTypeStats({ guildCode }: { guildCode: string }) {
  const [period, setPeriod] = useState('30')
  const [order, sort] = useState('name')
  const {
    data: maps,
    isLoading,
    error,
    isFetching,
    refetch
  } = useMapStats(guildCode, Number(period))
  const sorted = [...(maps ?? [])].sort((a, b) => {
    switch (order) {
      case 'attacks':
        return b.offense.attacks - a.offense.attacks
      case 'defenses':
        return b.defense.defends - a.defense.defends
      case 'winRate':
        return (
          (b.offense.attacks ? b.offense.winRate : -1) -
          (a.offense.attacks ? a.offense.winRate : -1)
        )
      case 'holdRate':
        return (
          (b.defense.defends ? b.defense.holdRate : -1) -
          (a.defense.defends ? a.defense.holdRate : -1)
        )
      default:
        return zoneDisplayName(a.zoneType).localeCompare(
          zoneDisplayName(b.zoneType),
          'en-US'
        )
    }
  })
  return (
    <>
      <Panel
        title="Zone performance"
        headingLevel={2}
        meta="This view uses the date of each attack, independent of the war range. Select a terrain image to enlarge it."
      >
        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Zone period"
            value={period}
            className={selectStyle}
            onChange={(e) => setPeriod(e.target.value)}
          >
            <option value="7">Last 7 days</option>
            <option value="30">Last 30 days</option>
            <option value="90">Last 90 days</option>
            <option value="0">All time</option>
          </select>
          <select
            aria-label="Sort zones by"
            value={order}
            className={selectStyle}
            onChange={(e) => sort(e.target.value)}
          >
            <option value="name">Zone name</option>
            <option value="attacks">Most attacks</option>
            <option value="defenses">Most defenses</option>
            <option value="winRate">Highest win rate</option>
            <option value="holdRate">Highest hold rate</option>
          </select>
        </div>
      </Panel>
      {isLoading && (
        <div role="status">
          <span className="sr-only">Loading zones…</span>
          <Skeleton className="h-56 rounded-xl" />
        </div>
      )}
      {error && (
        <WarReadNotice
          area="zones"
          retry={() => void refetch()}
          busy={isFetching}
          stale={!!maps}
        />
      )}
      {maps &&
        (sorted.length ? (
          <ZoneStatsGrid zones={sorted} />
        ) : (
          <p role="status" className="text-sm text-secondary-wh40k">
            No zone activity in this period. Try a longer period.
          </p>
        ))}
    </>
  )
}

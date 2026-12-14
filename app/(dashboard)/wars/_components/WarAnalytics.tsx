'use client'

import { useId, useState } from 'react'
import { PageHeader, SegmentedToggle, Skeleton } from '@tacticus/ui-kit'
import { isFeatureEnabled } from '@/app/lib/utils/feature-flags'
import {
  useWarAnalyticsData,
  type RangeOption
} from './_hooks/useWarAnalyticsData'
import {
  buildWarAnalyticsSummary,
  rangeLabel
} from './war-analytics-summary-model'
import { MetricOverview } from './MetricOverview'
import { WarContributors } from './WarContributors'
import { WarPointsReport } from './WarPointsReport'
import { WarActivityPanel } from './WarActivityPanel'
import { PlayerRankingPanel } from './PlayerRankingPanel'
import { WarReadNotice } from './WarReadNotice'
import { selectStyle } from './MetricSearch'
import ZoneTypeStats from '../metrics/ZoneTypeStats'

const views = {
  overview: 'Overview',
  points: 'War Points',
  players: 'Players',
  activity: 'Activity',
  ranking: 'Ranking',
  zones: 'Zones'
}
type View = keyof typeof views

export default function WarAnalytics({ guildCode }: { guildCode: string }) {
  const prefix = useId()
  const [view, setView] = useState<View>('overview')
  const [range, setRange] = useState<RangeOption>('6')
  const [excluded, change] = useState(new Set<string>())
  const { data, isLoading, error, refetch, isFetching } = useWarAnalyticsData(
    guildCode,
    range
  )
  const periods = new Set<RangeOption>(['6', '12', '24', 'all'])
  for (const season of data?.seasons ?? [])
    periods.add(('season:' + season) as RangeOption)
  periods.add(range)
  const tabs = (Object.keys(views) as View[]).filter(
    (id) => id !== 'ranking' || isFeatureEnabled('warPlayerRanking')
  )
  const summary = data && buildWarAnalyticsSummary(data)
  function report() {
    if (view === 'zones') return <ZoneTypeStats guildCode={guildCode} />
    if (!data || !summary) return null
    if (!data.wars.length)
      return (
        <p className="rounded-xl border border-(--card-border) bg-(--card-bg) p-(--kit-pad) text-sm text-secondary-wh40k">
          No completed wars found for this range. Try a different period.
        </p>
      )
    switch (view) {
      case 'overview':
        return <MetricOverview summary={summary} wars={data.wars} />
      case 'points':
        return (
          <WarPointsReport
            guildCode={guildCode}
            data={data}
            excluded={excluded}
            change={change}
          />
        )
      case 'players':
        return <WarContributors players={data.players} summary={summary} />
      case 'activity':
        return (
          <WarActivityPanel
            playerActivity={data.playerActivity}
            range={range}
            warsCount={data.wars.length}
            summary={summary}
          />
        )
      case 'ranking':
        return (
          <PlayerRankingPanel
            guildCode={guildCode}
            range={range}
            wars={data.wars}
          />
        )
    }
  }
  return (
    <div className="space-y-(--kit-gap) text-primary-wh40k">
      <PageHeader
        title="Guild Metrics"
        className="items-center justify-between [&>div:first-child]:basis-auto [&>div:last-child]:basis-auto"
        actions={
          view === 'zones' ? null : (
            <select
              className={selectStyle + ' w-36 sm:w-44'}
              value={range}
              aria-label="War range"
              onChange={(e) => {
                const selected = [...periods].find(
                  (period) => period === e.target.value
                )
                if (selected && selected !== range) {
                  setRange(selected)
                  change(new Set())
                }
              }}
            >
              {[...periods].map((key) => (
                <option key={key} value={key}>
                  {rangeLabel(key)}
                </option>
              ))}
            </select>
          )
        }
      />
      <SegmentedToggle<View>
        semantics="tab"
        label="Guild metrics"
        idPrefix={prefix}
        value={view}
        onChange={setView}
        className={
          'grid w-full grid-cols-3 [&_button]:min-h-11 [&_button]:px-1 [&_button]:text-sm ' +
          (tabs.length === 6 ? 'sm:grid-cols-6' : 'sm:grid-cols-5')
        }
        options={tabs.map((id) => ({
          value: id,
          label: views[id],
          controls: prefix + '-panel-' + id
        }))}
      />
      {tabs.map((id) => (
        <div
          role="tabpanel"
          key={id}
          id={prefix + '-panel-' + id}
          aria-labelledby={prefix + '-' + id}
          hidden={view !== id}
          className="min-w-0 space-y-(--kit-gap)"
        >
          {view === id && (
            <>
              {view !== 'zones' && isLoading && (
                <div role="status" className="space-y-2">
                  <span className="sr-only">Loading guild metrics…</span>
                  <Skeleton className="h-40 rounded-xl" />
                  <Skeleton className="h-56 rounded-xl" />
                </div>
              )}
              {view !== 'zones' && error && (
                <WarReadNotice
                  area="guild metrics"
                  busy={isFetching}
                  stale={!!data}
                  retry={() => void refetch()}
                />
              )}
              {report()}
            </>
          )}
        </div>
      ))}
    </div>
  )
}

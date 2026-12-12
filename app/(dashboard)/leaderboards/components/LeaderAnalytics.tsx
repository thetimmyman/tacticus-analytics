'use client'

import { useEffect, useId, useState } from 'react'
import { PageHeader, Panel, SegmentedToggle } from '@tacticus/ui-kit'
import { RotateCcw } from 'lucide-react'
import PlayerBattleLog from '@/app/components/PlayerBattleLog'
import { dbClient } from '@/app/lib/db/client'
import { useDataContext } from '@/app/lib/hooks/useDataContext'
import { getBossDisplayName } from '@/app/lib/utils/bossNames'
import { loadClusterReport, type ClusterReport } from './cluster-report-data'
import { GuildStandings } from './GuildStandings'
import ClusterBossMatrix from './ClusterBossMatrix'

type View = 'guilds' | 'bosses' | 'activity'

const action =
  'inline-flex min-h-11 items-center justify-center gap-1.5 rounded-lg border border-(--card-border) px-3 text-sm font-semibold text-primary-wh40k hover:bg-(--hover-bg)'
const field =
  'mt-1 block min-h-11 w-full min-w-0 rounded-lg border border-(--card-border) bg-(--bg-secondary) px-2 text-sm font-normal text-primary-wh40k [--select-arrow-space:1.6rem] [background-position:right_4px_center] [background-size:16px_16px]'

export default function LeaderAnalytics({ season }: { season: string }) {
  const { context, loading } = useDataContext()
  const ready =
    context.accessLevel === 'cluster'
      ? !!context.clusterCode
      : context.accessLevel === 'guild' && !!context.guildCode
  return (
    <>
      <PageHeader title="Cluster Analytics" meta={'Season ' + season} />
      {loading ? (
        <p role="status" className="text-sm text-secondary-wh40k">
          Checking membership…
        </p>
      ) : !ready ? (
        <p role="alert" className="text-sm text-primary-wh40k">
          Guild membership is required to view analytics.
        </p>
      ) : (
        <Report
          key={[
            season,
            context.accessLevel,
            context.clusterCode,
            context.guildCode
          ].join('|')}
          season={season}
          scope={context}
        />
      )}
    </>
  )
}

function Report({
  season,
  scope
}: {
  season: string
  scope: ReturnType<typeof useDataContext>['context']
}) {
  const { accessLevel, guildCode, clusterCode } = scope
  const id = useId()
  const [view, setView] = useState<View>('guilds')
  const [opened, setOpened] = useState<View[]>(['guilds'])
  const [result, setResult] = useState<ClusterReport | null>(null)
  const [failed, setFailed] = useState(false)
  const [attempt, reload] = useState(0)
  const [refreshing, setRefreshing] = useState(false)
  const [guild, setGuild] = useState('')
  const [boss, setBoss] = useState('')
  const [logKey, resetLog] = useState(0)
  useEffect(() => {
    const controller = new AbortController()
    const { signal } = controller
    void loadClusterReport(
      dbClient(),
      { accessLevel, guildCode, clusterCode },
      season,
      signal
    )
      .then((model) => {
        if (signal.aborted) return
        setResult(model)
        setGuild((code) =>
          model.metrics.some((row) => row.guild === code) ? code : ''
        )
        setBoss((name) => (model.availableBosses.includes(name) ? name : ''))
      })
      .catch(() => {
        if (!signal.aborted) setFailed(true)
      })
      .finally(() => {
        if (!signal.aborted) setRefreshing(false)
      })
    return () => controller.abort()
  }, [season, guildCode, clusterCode, accessLevel, attempt])

  function retry() {
    setFailed(false)
    setRefreshing(true)
    reload((n) => n + 1)
  }
  function navigate(next: View) {
    setView(next)
    setOpened((previous) =>
      previous.includes(next) ? previous : [...previous, next]
    )
  }
  function activity(code: string) {
    setGuild(code)
    setBoss('')
    resetLog((n) => n + 1)
    navigate('activity')
    requestAnimationFrame(() => {
      const target = document.getElementById(id + '-activity')
      target?.focus({ preventScroll: true })
      target?.scrollIntoView?.({ block: 'start' })
    })
  }
  const options: { value: View; label: string }[] = [
    { value: 'guilds', label: 'Guilds' },
    ...(accessLevel === 'cluster'
      ? [{ value: 'bosses' as const, label: 'Bosses' }]
      : []),
    { value: 'activity', label: 'Activity' }
  ]
  const pending = (
    <p role="status" className="py-4 text-sm text-secondary-wh40k">
      Loading guild activity…
    </p>
  )
  const empty = (
    <p className="py-4 text-sm text-secondary-wh40k">
      No guild activity recorded for season {season}.
    </p>
  )
  return (
    <div className="min-w-0 space-y-(--kit-gap)">
      <SegmentedToggle<View>
        label="Cluster reports"
        idPrefix={id}
        semantics="tab"
        value={view}
        onChange={navigate}
        options={options.map((option) => ({
          ...option,
          controls: id + '-' + option.value + '-panel'
        }))}
        className="w-full sm:w-auto [&>button]:min-h-11 [&>button]:scroll-mt-16 [&>button]:px-3 [&>button]:text-sm sm:[&>button]:px-5"
      />
      {failed && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-2 text-sm text-primary-wh40k"
        >
          {result
            ? 'Couldn’t refresh. Showing the last loaded results.'
            : 'Couldn’t load guild activity.'}
          <button type="button" className={action} onClick={retry}>
            Retry guilds
          </button>
        </div>
      )}
      {options.map(({ value }) => (
        <div
          key={value}
          hidden={view !== value}
          id={id + '-' + value + '-panel'}
          role="tabpanel"
          aria-labelledby={id + '-' + value}
        >
          {opened.includes(value) &&
            (value === 'bosses' && clusterCode ? (
              <ClusterBossMatrix
                season={season}
                clusterCode={clusterCode}
                labels={result?.guildLabels}
              />
            ) : !result ? (
              failed ? null : (
                pending
              )
            ) : !result.metrics.length ? (
              empty
            ) : value === 'guilds' ? (
              <GuildStandings
                result={result}
                activity={activity}
                refreshing={refreshing}
                retry={retry}
              />
            ) : (
              <div className="space-y-(--kit-gap)">
                <Panel>
                  <div className="flex min-w-0 flex-wrap items-end gap-2 text-xs font-semibold text-secondary-wh40k">
                    <label className="min-w-0 flex-[1_1_13rem]">
                      Guild
                      <select
                        className={field}
                        value={guild}
                        onChange={(event) =>
                          setGuild(event.currentTarget.value)
                        }
                      >
                        <option value="">All guilds</option>
                        {result.metrics.map((row) => (
                          <option key={row.guild} value={row.guild}>
                            {result.guildLabels[row.guild]}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="min-w-0 flex-[1_1_13rem]">
                      Boss
                      <select
                        className={field}
                        value={boss}
                        onChange={(event) => setBoss(event.currentTarget.value)}
                      >
                        <option value="">All bosses</option>
                        {result.availableBosses.map((name) => (
                          <option key={name} value={name}>
                            {getBossDisplayName(name) || name}
                          </option>
                        ))}
                      </select>
                    </label>
                    <button
                      type="button"
                      className={action}
                      onClick={() => activity('')}
                    >
                      <RotateCcw aria-hidden className="size-4" />
                      Reset filters
                    </button>
                  </div>
                </Panel>
                <PlayerBattleLog
                  key={logKey}
                  guild={
                    guild ||
                    (accessLevel === 'guild'
                      ? (guildCode ?? undefined)
                      : undefined)
                  }
                  season={season}
                  showAllGuilds={!guild && accessLevel === 'cluster'}
                  bossFilter={boss || undefined}
                  guildLabels={result.guildLabels}
                />
              </div>
            ))}
        </div>
      ))}
    </div>
  )
}

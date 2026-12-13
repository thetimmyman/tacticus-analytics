'use client'

import { lazy, Suspense, useEffect, useState, type ReactNode } from 'react'
import { RefreshCw } from 'lucide-react'
import {
  Button,
  Chip,
  EmptyState,
  PageHeader,
  SegmentedToggle,
  Spinner
} from '@tacticus/ui-kit'
import type { VOTLWData } from './hooks/useVOTLWData'
import { rankedPlayers, tokenRule } from './season-report'
import { VOTLWPodium } from './VOTLWPodium'
import VOTLWSeasonStats from './VOTLWSeasonStats'
import VOTLWLeaderboard from './VOTLWLeaderboard'
import { VOTLWScore } from './VOTLWScore'

const Stages = lazy(() => import('./VOTLWIndividualAwards'))
const Honors = lazy(() => import('./VOTLWBattlefieldHonors'))
const Scoring = lazy(() => import('./VOTLWCalculationsFAQ'))

const views = ['standings', 'stages', 'honors', 'scoring'] as const
type View = (typeof views)[number]
const tabs = views.map((value) => ({
  value,
  label: value.charAt(0).toUpperCase() + value.slice(1),
  controls: 'awards-panel-' + value
}))

function Pending({ children }: { children: ReactNode }) {
  return (
    <div
      role="status"
      className="flex min-h-24 items-center justify-center gap-2 text-sm text-secondary-wh40k"
    >
      <Spinner size="sm" aria-hidden />
      {children}
    </div>
  )
}
function eligibility(record: VOTLWData) {
  if (record.missingUsage)
    return 'Some token totals are unavailable. Scores are provisional.'
  const limit =
    record.offenderThreshold +
    ' missed ' +
    (record.offenderThreshold === 1 ? 'token' : 'tokens')
  switch (tokenRule(record)) {
    case 'active':
      return 'Stage awards exclude players with ' + limit + ' or more.'
    case 'pending':
      return 'The cutoff of ' + limit + ' applies after the season ends.'
    case 'unknown':
      return 'The token cutoff is on hold until the season end is known.'
    case 'off':
      return 'No missed-token cutoff for this guild.'
  }
}
type Props = {
  record?: VOTLWData
  guild: string
  season: string
  refreshAction: () => void
  loading?: boolean
  refreshing?: boolean
  failed?: boolean
  settings?: ReactNode
}

export function SeasonAwards({
  record,
  guild,
  season,
  refreshAction,
  loading,
  refreshing,
  failed,
  settings
}: Props) {
  const [active, setActive] = useState<View>('standings')
  const [name, setName] = useState<string | null>(null)
  const [visited, setVisited] = useState<View[]>(['standings'])
  const show = (view: View) => {
    setVisited((old) => (old.includes(view) ? old : [...old, view]))
    setActive(view)
    setName(null)
  }
  useEffect(() => {
    const restore = () =>
      show(
        views.find((view) => window.location.hash === '#' + view) ?? 'standings'
      )
    restore()
    window.addEventListener('hashchange', restore)
    window.addEventListener('popstate', restore)
    return () => {
      window.removeEventListener('hashchange', restore)
      window.removeEventListener('popstate', restore)
    }
  }, [])
  const select = (view: View) => {
    if (view === active) return
    window.history.pushState(window.history.state, '', '#' + view)
    show(view)
  }
  const final = record?.ended === true && !record.missingUsage && !failed
  const context = { guild, season }
  const entry =
    name && record
      ? rankedPlayers(record.playerPoints, '').find(
          (row) => row.player.displayName === name
        )
      : undefined
  const hasScores = !!record?.playerPoints.length
  return (
    <div className="grid min-w-0 grid-cols-1 gap-(--kit-gap) text-primary-wh40k">
      <PageHeader
        className="mb-0"
        title="Veteran of the Long War"
        kicker={
          <span className="wrap-anywhere">
            {record?.guildLabel || 'Guild raids'} · Season {season}
          </span>
        }
        meta={
          record && (
            <Chip
              tone={
                final ? 'good' : record.ended === false ? 'neutral' : 'warn'
              }
            >
              {record.ended === null
                ? 'Season end unknown'
                : final
                  ? 'Final standings'
                  : record.ended
                    ? 'Provisional'
                    : 'In progress'}
            </Chip>
          )
        }
        description={record ? eligibility(record) : undefined}
        actions={
          guild && (
            <Button
              variant="outline"
              type="button"
              disabled={refreshing || loading}
              aria-busy={refreshing || loading}
              onClick={refreshAction}
              className="min-h-11 gap-2 text-sm"
            >
              <RefreshCw
                className={
                  'size-4 ' + (refreshing ? 'motion-safe:animate-spin' : '')
                }
                aria-hidden
              />
              Refresh awards
            </Button>
          )
        }
      />
      {!guild ? (
        <EmptyState title="Select a guild">
          Choose a guild in the navigation to see its season awards.
        </EmptyState>
      ) : !record ? (
        loading ? (
          <Pending>Calculating the season standings…</Pending>
        ) : (
          <p
            role="alert"
            className="rounded-xl border border-(--card-border) bg-(--card-bg) p-(--kit-pad) text-sm"
          >
            Couldn’t load awards for this guild and season. Check your selection
            or refresh awards to try again.
          </p>
        )
      ) : (
        <>
          {failed && (
            <p
              role="alert"
              className="rounded-lg border border-(--card-border) bg-(--card-bg) p-3 text-sm"
            >
              Couldn’t refresh awards. You’re seeing the last available results
              for this season.
            </p>
          )}
          {refreshing && (
            <span role="status" className="sr-only">
              Refreshing awards…
            </span>
          )}
          {hasScores ? (
            <VOTLWPodium
              {...context}
              players={record.playerPoints}
              final={final}
              onScore={setName}
            />
          ) : (
            <EmptyState title="No scores yet">
              {record.attempts
                ? 'No battle has earned points. Open Scoring to see which hits count.'
                : 'There are no recorded battles for this guild and season. Choose another season or refresh after a raid.'}
            </EmptyState>
          )}
          <SegmentedToggle
            semantics="tab"
            idPrefix="awards"
            label="Season awards"
            options={tabs}
            value={active}
            onChange={select}
            className="w-full justify-self-start sm:w-auto [&_button]:min-h-11! [&_button]:px-1 sm:[&_button]:px-5 sm:[&_button]:text-sm"
          />
          {views.map((view) => (
            <div
              key={view}
              role="tabpanel"
              tabIndex={0}
              hidden={active !== view}
              id={'awards-panel-' + view}
              aria-labelledby={'awards-' + view}
              className="min-w-0 rounded-xl"
            >
              {visited.includes(view) && (
                <Suspense fallback={<Pending>Loading {view}…</Pending>}>
                  {view === 'standings' ? (
                    <div className="space-y-(--kit-gap)">
                      {record.seasonAwards && (
                        <VOTLWSeasonStats
                          {...context}
                          seasonAwards={record.seasonAwards}
                        />
                      )}
                      {hasScores && (
                        <VOTLWLeaderboard
                          {...context}
                          playerPoints={record.playerPoints}
                          onScore={setName}
                        />
                      )}
                    </div>
                  ) : view === 'stages' ? (
                    <Stages {...context} setWinners={record.setWinners} />
                  ) : view === 'honors' ? (
                    <Honors
                      {...context}
                      seasonAwards={record.seasonAwards}
                      improvementUnavailable={record.improvementUnavailable}
                    />
                  ) : (
                    <Scoring
                      rule={tokenRule(record)}
                      offenderThreshold={record.offenderThreshold}
                      missingUsage={record.missingUsage}
                    />
                  )}
                </Suspense>
              )}
            </div>
          ))}
          {settings}
          {entry && (
            <VOTLWScore
              {...context}
              entry={entry}
              close={() => setName(null)}
            />
          )}
        </>
      )}
    </div>
  )
}

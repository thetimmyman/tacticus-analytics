'use client'

import Link from 'next/link'
import { useEffect, useRef, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useRouter, useSearchParams } from 'next/navigation'
import { Button, EmptyState, PageHeader, Panel, Tabs } from '@tacticus/ui-kit'
import {
  ReleaseStageBadge,
  type ReleaseStage
} from '@/app/components/release/ReleaseStageBadge'
import { ArrowLeft, ChevronDown, RefreshCw } from 'lucide-react'
import type { RuleDraft } from './components/member-gap-analysis-shared'
import { MemberGapAnalysisTab } from './components/MemberGapAnalysisTab'
import { RosterCoverage, RosterSample } from './components/RosterCoverage'
import { LineupReadiness } from './components/LineupReadiness'
import { UnitPriorities } from './components/UnitPriorities'
import {
  fetchReport,
  RosterAccessError,
  sections,
  smallLink,
  type RosterReport,
  type Selection
} from './components/roster-development-model'

function Method({ report }: { report: RosterReport }) {
  return (
    <details className="rounded-lg border border-(--card-border) bg-(--card-bg) text-xs text-secondary-wh40k">
      <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 px-(--kit-pad) font-medium text-primary-wh40k">
        <span>Season {report.season} benchmarks · How the ranks work</span>
        <ChevronDown aria-hidden className="size-4 shrink-0" />
      </summary>
      <div className="grid gap-2 px-(--kit-pad) pb-(--kit-pad) text-sm md:grid-cols-2 md:gap-5">
        <p>
          Current rosters are compared with up to 10 lineups per boss from
          Season {report.season}, including prime fights. Each lineup has at
          least 30 attacks. We take the highest P90 values first. P90 is the
          damage at the 90th percentile.
        </p>
        <p>
          Rank adds up the benchmarks for each unit’s lineups, using average
          damage where P90 is unavailable. The value shown is the mean of those
          benchmarks. These are team results. They don’t predict how much damage
          an upgrade would add.
        </p>
      </div>
    </details>
  )
}

function NoResults({ report }: { report: RosterReport }) {
  const { members_total, members_with_api_key } = report.summary
  return (
    <Panel>
      <EmptyState
        title={
          !members_total
            ? 'No guild members yet'
            : !members_with_api_key
              ? 'No linked rosters'
              : 'No rosters could be read'
        }
        action={
          <Link className={smallLink} href="/guild-management/members">
            Review members
          </Link>
        }
      >
        {!members_total
          ? 'Roster coverage will appear once your guild has members.'
          : !members_with_api_key
            ? 'Members can link their game accounts in Profile. At least one linked roster is needed for this report.'
            : 'Check the game connections or refresh to try again. A failed read tells us nothing about ownership.'}
      </EmptyState>
    </Panel>
  )
}

export function RosterDevelopmentClient({
  guildCode,
  stage
}: {
  guildCode: string
  stage?: ReleaseStage | null
}) {
  const draftState = useState<RuleDraft | null>(null)
  const params = useSearchParams()
  const router = useRouter()
  const active = sections.find((s) => s.id === params.get('tab'))?.id ?? 'gaps'
  const season = params.get('season')?.trim() || ''
  const members = active === 'members'
  const [queries, setQueries] = useState({ gaps: '', development: '' })
  const destination = useRef<HTMLDivElement>(null)
  const moveFocus = useRef(false)
  const source = useRef<Selection>({})
  const { data, error, isFetching, refetch } = useQuery({
    queryKey: ['roster-development', 'report', guildCode, season],
    queryFn: ({ signal }) => fetchReport(guildCode, season, signal),
    enabled: !!guildCode && !members,
    staleTime: 5 * 60 * 1000,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    retry: false
  })
  const selection = {
    unit: params.get('unit') || undefined,
    boss: params.get('boss') || undefined
  }
  const origin = params.get('from') === 'development' ? 'development' : 'gaps'
  function change(
    tab: string,
    filters: Selection = {},
    mode: 'switch' | 'inspect' | 'filter' = 'switch'
  ) {
    const next = new URLSearchParams(params.toString())
    for (const key of ['tab', 'unit', 'boss', 'from']) next.delete(key)
    if (tab !== 'gaps') next.set('tab', tab)
    if (tab === 'compositions') {
      if (filters.boss) next.set('boss', filters.boss)
      if (filters.unit) next.set('unit', filters.unit)
      if (mode === 'inspect') next.set('from', active)
      if (mode === 'filter' && params.has('from')) next.set('from', origin)
    }
    const target = '/roster-development' + (next.size ? '?' + next : '')
    if (mode === 'filter') router.replace(target, { scroll: false })
    else router.push(target, { scroll: false })
  }
  function inspect(filters: Selection) {
    moveFocus.current = true
    source.current = filters
    change('compositions', filters, 'inspect')
  }
  useEffect(() => {
    if (!moveFocus.current || !destination.current) return
    moveFocus.current = false
    const previous = source.current
    const row =
      active === 'compositions'
        ? null
        : Array.from(
            destination.current.querySelectorAll<HTMLElement>(
              '[data-roster-unit],[data-roster-boss]'
            )
          ).find((button) =>
            previous.unit
              ? button.dataset.rosterUnit === previous.unit
              : previous.boss && button.dataset.rosterBoss === previous.boss
          )
    const target = row ?? destination.current
    target.focus({ preventScroll: true })
    target.scrollIntoView?.({ block: row ? 'center' : 'start' })
  }, [active])
  const failedAccess = error instanceof RosterAccessError
  const report = failedAccess ? undefined : data
  const retry = (
    <Button
      type="button"
      variant="outline"
      className="min-h-11 gap-2 text-sm"
      disabled={isFetching}
      onClick={() => void refetch()}
    >
      Try again
    </Button>
  )
  const unitTab = active === 'development' ? 'development' : 'gaps'
  function content() {
    if (!guildCode)
      return <EmptyState title="Choose a guild to see its roster" />
    if (members)
      return (
        <MemberGapAnalysisTab
          guildCode={guildCode}
          season={season}
          draftState={draftState}
        />
      )
    if (!report) {
      if (failedAccess)
        return (
          <EmptyState
            title="Officer access required"
            action={
              <Link href="/home" className={smallLink}>
                Back to Home
              </Link>
            }
          >
            Check that you’re signed in with an officer or leader account for
            this guild.
          </EmptyState>
        )
      if (error)
        return (
          <Panel>
            <EmptyState title="Couldn’t load roster coverage" action={retry}>
              Try again or open Member Analysis for a separate report.
            </EmptyState>
          </Panel>
        )
      return (
        <Panel>
          <div
            role="status"
            className="flex items-center gap-3 text-sm text-secondary-wh40k"
          >
            <RefreshCw
              className="size-4 shrink-0 motion-safe:animate-spin"
              aria-hidden
            />
            Reading linked rosters and matching lineups…
          </div>
        </Panel>
      )
    }
    if (!report.summary.members_with_roster)
      return <NoResults report={report} />
    const unavailable = report.warnings.length > 0
    return (
      <div className="grid min-w-0 gap-(--kit-gap)">
        {error && (
          <div role="alert" className="text-sm text-primary-wh40k">
            Refresh failed. The previous sample is still visible.
          </div>
        )}
        <RosterSample report={report} showJump={active !== 'compositions'} />
        {!report.meta_teams_analyzed ? (
          <Panel>
            <EmptyState
              title={
                unavailable
                  ? 'Benchmarks unavailable'
                  : 'No qualifying lineups for Season ' + report.season
              }
            >
              {unavailable
                ? 'The full Meta Atlas sample could not be loaded. Refresh to try again.'
                : 'Try another season. A lineup needs at least 30 attacks to qualify.'}
            </EmptyState>
          </Panel>
        ) : (
          <>
            {active === 'compositions' ? (
              <>
                {params.has('from') && (
                  <button
                    type="button"
                    className={smallLink + ' justify-self-start'}
                    onClick={() => {
                      moveFocus.current = true
                      change(origin)
                    }}
                  >
                    <ArrowLeft aria-hidden className="size-4" />
                    Back to{' '}
                    {origin === 'development' ? 'Development' : 'Gap Analysis'}
                  </button>
                )}
                <LineupReadiness
                  key={report.season}
                  report={report}
                  selection={selection}
                  onSelection={(next) => change('compositions', next, 'filter')}
                />
              </>
            ) : (
              <div className="grid min-w-0 items-start gap-(--kit-gap) lg:grid-cols-[minmax(0,1.7fr)_minmax(18rem,1fr)]">
                <UnitPriorities
                  report={report}
                  owned={active === 'development'}
                  search={queries[unitTab]}
                  onSearch={(value) =>
                    setQueries((old) => ({ ...old, [unitTab]: value }))
                  }
                  onOpen={inspect}
                />
                <RosterCoverage report={report} onOpen={inspect} />
              </div>
            )}
            <Method report={report} />
          </>
        )}
      </div>
    )
  }

  const label = season || (!members && report?.season)
  return (
    <div className="min-w-0">
      <PageHeader
        title="Roster Development"
        kicker={'Guild Ops' + (label ? ' · Season ' + label : '')}
        meta={
          <>
            {stage && <ReleaseStageBadge stage={stage} size="md" />}
            {!members && guildCode && report ? (
              <Button
                className="ml-auto min-h-11 min-w-11 gap-2 text-sm max-sm:px-0"
                variant="outline"
                disabled={isFetching}
                onClick={() => void refetch()}
              >
                <RefreshCw
                  aria-hidden
                  className={
                    'size-4 ' + (isFetching ? 'motion-safe:animate-spin' : '')
                  }
                />
                <span className="max-sm:sr-only">
                  {isFetching ? 'Refreshing…' : 'Refresh rosters'}
                </span>
              </Button>
            ) : null}
          </>
        }
      />
      <Tabs
        compact
        mobileColumns={2}
        value={active}
        onChange={(tab) => {
          if (tab !== active) change(tab)
        }}
        tabs={sections.map((section) => ({
          ...section,
          content:
            section.id === active ? (
              <div
                ref={destination}
                tabIndex={-1}
                className="min-w-0 scroll-mt-28"
              >
                {content()}
              </div>
            ) : null
        }))}
      />
    </div>
  )
}

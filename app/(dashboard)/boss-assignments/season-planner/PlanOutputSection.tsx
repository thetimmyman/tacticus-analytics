'use client'

import {
  useId,
  useRef,
  useState,
  type Dispatch,
  type SetStateAction
} from 'react'
import { formatNumber } from '@tacticus/app-core/formatters'
import { BossPortrait } from '@/app/components/ui/BossPortrait'
import { InlineAlert } from '@/app/components/ui/InlineAlert'
import { ChevronRight, Settings2, Save } from 'lucide-react'
import { useMediaQuery } from '@/app/lib/hooks/useMediaQuery'
import { Jump, quietClass, passName } from './plan-controls'
import DailySpend from './DailySpend'
import ScheduleSessions from './ScheduleSessions'
import {
  DataTable,
  SegmentedToggle,
  Panel,
  type DataTableColumn
} from '@tacticus/ui-kit'
import { getBossDisplayName } from '@/app/lib/resolvers/boss-identity'
import type {
  PlannedSession,
  PlannerResult
} from '@/app/lib/boss-assignments/season-planner/planner-engine'
import { summarizeSequenceBudget } from '@/app/lib/season-forecast/boss-feasibility-math'
import BossFeasibilityTable from '@/app/(dashboard)/boss-assignments/season-planner/BossFeasibilityTable'
import LoopsCard from '@/app/(dashboard)/boss-assignments/season-planner/LoopsCard'
import {
  IS_DEV,
  STAGE_TIMELINE_PAGE_SIZE,
  formatDateTime
} from '@/app/(dashboard)/boss-assignments/season-planner/planner-format'
import type {
  GeneratedSeasonPlanPayload,
  LoopTimelineRow,
  PerPlayerTotalsRow,
  ScheduleWindow,
  StageTimelineRow
} from '@/app/(dashboard)/boss-assignments/season-planner/planner-types'

const views = [
  { value: 'sessions', label: 'Sessions' },
  { value: 'players', label: 'Players' },
  { value: 'stages', label: 'Stages' },
  { value: 'loops', label: 'Loops' }
] as const
type View = (typeof views)[number]['value']
interface PlanOutputSectionProps {
  saved: boolean
  save: {
    savePlan: () => Promise<void>
    saveLoading: boolean
    savedPlanId: string | null
    editingPlanId: string | null
    saveError: string | null
  } | null
  viewOnly: boolean
  scheduleWindow: ScheduleWindow
  setScheduleWindow: Dispatch<SetStateAction<ScheduleWindow>>
  displayedPlan: GeneratedSeasonPlanPayload | null
  metrics: PlannerResult['metrics'] | null
  sequenceBudget: ReturnType<typeof summarizeSequenceBudget> | null
  warnings: PlannerResult['warnings']
  totalTokens: { spent: number; held: number }
  loopTimelineWindow: LoopTimelineRow[]
  stageTimelineWindow: StageTimelineRow[]
  visibleStageTimeline: StageTimelineRow[]
  stageTimelineTruncated: boolean
  showFullStageTimeline: boolean
  setShowFullStageTimeline: Dispatch<SetStateAction<boolean>>
  perPlayer: PerPlayerTotalsRow[]
  sessionsWindow: PlannedSession[]
  rosterNameById: Map<string, string>
  rawPlanJson: string | null
  showRaw: boolean
  timeZone: string
  hasMounted: boolean
  labelFor: (displayName: string | null | undefined) => string
}

export default function PlanOutputSection({
  saved,
  save,
  viewOnly,
  scheduleWindow,
  setScheduleWindow,
  displayedPlan,
  metrics,
  sequenceBudget,
  warnings,
  totalTokens,
  loopTimelineWindow,
  stageTimelineWindow,
  visibleStageTimeline,
  stageTimelineTruncated,
  showFullStageTimeline,
  setShowFullStageTimeline,
  perPlayer,
  sessionsWindow,
  rosterNameById,
  rawPlanJson,
  showRaw,
  timeZone,
  hasMounted,
  labelFor
}: PlanOutputSectionProps) {
  const [view, setView] = useState<View>('sessions')
  const [selected, setSelected] = useState('')
  const narrow = useMediaQuery('(max-width:767px)')
  const id = useId()
  const choosePlayer = (player: string) => {
    setView('sessions')
    setSelected(player)
    sessionPanel.current?.focus({ preventScroll: true })
    sessionPanel.current?.scrollIntoView?.({ block: 'start' })
  }
  const sessionPanel = useRef<HTMLDivElement>(null)
  const stageTimelineColumns: DataTableColumn<StageTimelineRow>[] = [
    {
      key: 'start',
      header: 'Start',
      sortable: false,
      render: (row) => formatDateTime(row.startAt, timeZone, hasMounted)
    },
    {
      key: 'end',
      header: 'End',
      sortable: false,
      render: (row) => formatDateTime(row.endAt, timeZone, hasMounted)
    },
    {
      key: 'stage',
      header: 'Stage',
      sortable: false,
      render: (row) => (
        <span className="text-primary-wh40k">{row.stageCode}</span>
      )
    },
    {
      key: 'loop',
      header: 'Loop',
      sortable: false,
      render: (row) => passName(row.loopIndex)
    },
    {
      key: 'boss',
      header: 'Boss',
      sortable: false,
      render: (row) => (
        <span className="text-primary-wh40k whitespace-normal wrap-anywhere">
          {getBossDisplayName(row.bossName)}
          {row.encounterId ? ' · Prime ' + row.encounterId : ''}
        </span>
      )
    },
    {
      key: 'tokens',
      header: 'Tokens',
      sortable: false,
      render: (row) => formatNumber(row.tokens)
    },
    {
      key: 'topAttackers',
      header: 'Top attackers',
      sortable: false,
      render: (row) =>
        row.players
          .slice(0, 3)
          .map((p) => `${labelFor(p.displayName)} (${p.tokens})`)
          .join(', ') || '-'
    }
  ]

  const perPlayerColumns: DataTableColumn<PerPlayerTotalsRow>[] = [
    {
      key: 'player',
      header: 'Player',
      sortable: false,
      render: (p) => (
        <button
          type="button"
          className="min-h-11 text-left text-sm font-semibold whitespace-normal text-primary-wh40k underline decoration-(--card-border) underline-offset-4 wrap-anywhere hover:decoration-current"
          aria-label={'Sessions for ' + labelFor(p.displayName)}
          onClick={() => choosePlayer(p.playerId)}
        >
          {labelFor(p.displayName)}
        </button>
      )
    },
    {
      key: 'sessions',
      header: 'Sessions',
      sortable: false,
      render: (p) => p.sessions
    },
    {
      key: 'spent',
      header: 'Spent',
      sortable: false,
      render: (p) => p.spent
    },
    {
      key: 'held',
      header: 'Held',
      sortable: false,
      render: (p) => p.held
    }
  ]

  if (!displayedPlan)
    return (
      <div
        role="region"
        aria-label="Season plan results"
        id="planner-schedule"
        tabIndex={-1}
        className="px-1 text-xs text-secondary-wh40k"
      >
        {viewOnly
          ? 'Load a saved plan to view its schedule.'
          : 'Generate a plan or load a saved plan to view output.'}
      </div>
    )
  const { saveError, savedPlanId, editingPlanId } = save ?? {}
  const windowLabel = scheduleWindow === 'all' ? 'full plan' : scheduleWindow
  const scheduleDate = (value: string) =>
    formatDateTime(value, timeZone, hasMounted)
  const count = (value: number | undefined) =>
    typeof value === 'number' && Number.isFinite(value)
      ? formatNumber(value)
      : '—'
  const stages = displayedPlan.remainingBossSequence ?? []
  return (
    <div
      id="planner-schedule"
      tabIndex={-1}
      role="region"
      aria-label="Season plan results"
      data-sessions-per-day={displayedPlan.sessions_per_day}
      data-tokens-spent={metrics?.tokensSpent}
      data-wasted-tokens={metrics?.wastedTokens}
      data-bosses-defeated={metrics?.bossesDefeated}
      data-loop-advances={metrics?.loopAdvances}
      className={
        '@container/sessions min-w-0 space-y-(--kit-gap) ' +
        // When the settings fit on one row, leave them in reach to compare runs.
        (viewOnly ? 'scroll-mt-20' : '@min-[46rem]/planner:scroll-mt-36')
      }
    >
      <Panel>
        <div className="space-y-(--kit-gap)">
          <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-1">
            <h3 className="text-base/tight font-bold text-pretty text-primary-wh40k">
              {saved ? 'Saved schedule' : 'Projected schedule'} · Season{' '}
              {displayedPlan.season}
            </h3>
            <p className="col-span-2 row-start-2 mt-0.5 text-xs leading-relaxed text-pretty text-secondary-wh40k wrap-anywhere @min-[37rem]/sessions:col-span-1">
              {scheduleDate(displayedPlan.snapshot_at)} to{' '}
              {scheduleDate(displayedPlan.season_end_at)} · {timeZone}
            </p>
            <div className="col-start-2 row-start-1 flex items-center gap-1 @min-[37rem]/sessions:[grid-row:1/span_2]">
              <Jump to="setup">
                <Settings2 size={16} aria-hidden="true" />
                <span
                  className={
                    save
                      ? 'sr-only @min-[33rem]/sessions:not-sr-only'
                      : undefined
                  }
                >
                  Setup
                </span>
              </Jump>
              {save ? (
                <button
                  type="button"
                  onClick={() => void save.savePlan()}
                  disabled={
                    !!savedPlanId ||
                    save.saveLoading ||
                    !displayedPlan.season_id
                  }
                  className={quietClass + ' text-xs'}
                >
                  <Save
                    className="hidden @min-[25rem]/sessions:block"
                    size={16}
                    aria-hidden="true"
                  />
                  {save.saveLoading
                    ? 'Saving…'
                    : savedPlanId
                      ? 'Plan saved'
                      : editingPlanId
                        ? 'Save Changes'
                        : 'Save Plan'}
                </button>
              ) : null}
            </div>
          </div>
          {saveError ? (
            <div
              role="alert"
              aria-label="Season plan save error"
              className="text-sm font-medium text-primary-wh40k"
            >
              {saveError}
            </div>
          ) : null}
          {savedPlanId ? (
            <div
              role="status"
              aria-label="Season plan save result"
              data-saved-plan-id={savedPlanId}
              className="text-sm font-medium text-primary-wh40k"
            >
              {editingPlanId
                ? 'Plan saved. Changes applied.'
                : 'Plan saved. Open saved plans to revisit it.'}
            </div>
          ) : null}

          <div
            className={
              'grid items-stretch gap-2 ' +
              (displayedPlan.plan.sessions.length
                ? '@min-[40rem]/sessions:grid-cols-2'
                : '')
            }
          >
            <div className="rounded-lg border border-(--card-border) bg-(--bg-secondary) px-2.5 py-2">
              <p className="mb-1 text-xs font-semibold text-secondary-wh40k">
                Season total
              </p>
              <dl className="grid grid-cols-4 gap-2 text-primary-wh40k">
                {(
                  [
                    ['Spent', totalTokens.spent],
                    ['Wasted', metrics?.wastedTokens],
                    ['Bosses', metrics?.bossesDefeated],
                    ['Loops', metrics?.loopAdvances]
                  ] as const
                ).map(([label, value]) => (
                  <div className="min-w-0" key={label}>
                    <dt className="text-xs text-secondary-wh40k">
                      {label}
                      {label === 'Bosses' ? (
                        <span className="sr-only"> defeated</span>
                      ) : label === 'Loops' ? (
                        <span className="sr-only"> advanced</span>
                      ) : (
                        <span className="sr-only"> tokens</span>
                      )}
                    </dt>
                    <dd className="text-xl leading-snug font-bold tabular-nums">
                      {count(value)}
                    </dd>
                  </div>
                ))}
              </dl>
              <p className="mt-1 text-xs text-secondary-wh40k">
                {count(totalTokens.held)} held across sessions ·{' '}
                {displayedPlan.sessions_per_day}{' '}
                {displayedPlan.sessions_per_day === 1 ? 'session' : 'sessions'}
                /day · {displayedPlan.lookback_days}-day history
              </p>
            </div>
            <DailySpend
              sessions={displayedPlan.plan.sessions}
              timeZone={timeZone}
            />
          </div>
          {warnings.length > 0 ? (
            <InlineAlert title="Plan notes" tone="warning">
              <ul>
                {Array.from(new Set(warnings)).map((warning) => (
                  <li key={warning}>{warning}</li>
                ))}
              </ul>
            </InlineAlert>
          ) : null}
          <div className="flex flex-col items-start justify-between gap-2 @min-[43rem]/sessions:flex-row @min-[43rem]/sessions:items-center">
            <SegmentedToggle<ScheduleWindow>
              label="Time from snapshot"
              value={scheduleWindow}
              onChange={(value) => {
                setScheduleWindow(value)
                setShowFullStageTimeline(false)
              }}
              options={[
                { value: '24h', label: '24h' },
                { value: '48h', label: '48h' },
                { value: '7d', label: '7 days' },
                { value: 'all', label: 'Full plan' }
              ]}
              className="no-transition w-full @min-[43rem]/sessions:w-auto"
            />
            <SegmentedToggle<View>
              label="Schedule view"
              semantics="tab"
              value={view}
              onChange={setView}
              idPrefix={id}
              options={views.map((option) => ({
                ...option,
                controls: id + '-content'
              }))}
              className="no-transition w-full rounded-none border-0 border-b bg-transparent p-0 @min-[43rem]/sessions:w-auto [&>button]:rounded-none [&>button]:border-b-2 [&>button]:border-transparent [&>button]:px-1.5 sm:[&>button]:px-2.5 [&>button[aria-selected=true]]:border-(--accent) [&>button[aria-selected=true]]:bg-transparent [&>button[aria-selected=true]]:text-primary-wh40k"
            />
          </div>
          <div
            ref={sessionPanel}
            id={id + '-content'}
            role="tabpanel"
            aria-labelledby={id + '-' + view}
            tabIndex={0}
            className="min-w-0 scroll-mt-32 rounded-lg @min-[43rem]/sessions:scroll-mt-16"
          >
            {view === 'sessions' ? (
              <ScheduleSessions
                key={scheduleWindow}
                sessions={sessionsWindow}
                allSessions={displayedPlan.plan.sessions}
                selected={selected}
                onSelect={setSelected}
                timeZone={timeZone}
                hasMounted={hasMounted}
                scheduleWindow={scheduleWindow}
                labelFor={labelFor}
                rosterNameById={rosterNameById}
              />
            ) : null}
            {view === 'loops' ? (
              <LoopsCard
                loopTimelineWindow={loopTimelineWindow}
                scheduleWindow={scheduleWindow}
                timeZone={timeZone}
                hasMounted={hasMounted}
              />
            ) : null}
            {view === 'stages' ? (
              <section className="min-w-0 space-y-2 rounded-lg">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h4 className="text-sm font-bold text-primary-wh40k">
                    Stage timeline ({windowLabel})
                  </h4>
                  {scheduleWindow === 'all' &&
                  stageTimelineWindow.length > STAGE_TIMELINE_PAGE_SIZE ? (
                    <button
                      type="button"
                      className={quietClass}
                      aria-expanded={showFullStageTimeline}
                      onClick={() =>
                        setShowFullStageTimeline((value) => !value)
                      }
                    >
                      {showFullStageTimeline
                        ? 'Show fewer'
                        : 'Show all (' + stageTimelineWindow.length + ')'}
                    </button>
                  ) : null}
                </div>
                {visibleStageTimeline.length ? (
                  <>
                    {narrow ? (
                      <ol className="divide-y divide-(--card-border)">
                        {visibleStageTimeline.map((row) => (
                          <li
                            key={row.segmentKey}
                            className="flex min-w-0 items-start gap-2 py-3"
                          >
                            <span aria-hidden="true" className="shrink-0">
                              <BossPortrait
                                bossName={row.bossName}
                                size="small"
                              />
                            </span>
                            <div className="min-w-0 flex-1 text-xs leading-relaxed text-secondary-wh40k wrap-anywhere">
                              <div className="flex min-w-0 flex-wrap justify-between gap-1 text-primary-wh40k">
                                <b className="text-sm">
                                  {getBossDisplayName(row.bossName)}
                                </b>
                                <b>
                                  {row.tokens}{' '}
                                  {row.tokens === 1 ? 'token' : 'tokens'}
                                </b>
                              </div>
                              <p>
                                {row.stageCode} · {passName(row.loopIndex)}
                                {row.encounterId
                                  ? ' · Prime ' + row.encounterId
                                  : ''}
                              </p>
                              <p>
                                {scheduleDate(row.startAt)}
                                {row.endAt !== row.startAt
                                  ? ' to ' + scheduleDate(row.endAt)
                                  : ''}
                              </p>
                              <p className="text-primary-wh40k">
                                {row.players
                                  .map(
                                    (player) =>
                                      labelFor(player.displayName) +
                                      ' (' +
                                      player.tokens +
                                      ')'
                                  )
                                  .join(', ')}
                              </p>
                            </div>
                          </li>
                        ))}
                      </ol>
                    ) : (
                      <DataTable
                        rows={visibleStageTimeline}
                        columns={stageTimelineColumns}
                        rowKey={(row) => row.segmentKey}
                        stickyHeader
                        maxHeight="31rem"
                        stickyFirstColumn={false}
                        empty={null}
                      />
                    )}
                    {stageTimelineTruncated ? (
                      <p className="text-xs text-secondary-wh40k">
                        Showing {visibleStageTimeline.length} of{' '}
                        {stageTimelineWindow.length} stage segments.
                      </p>
                    ) : null}
                  </>
                ) : (
                  <p className="text-sm text-secondary-wh40k">
                    No stage progress in this window.
                  </p>
                )}
              </section>
            ) : null}
            {view === 'players' ? (
              <section className="min-w-0 space-y-2 rounded-lg">
                <h4 className="text-sm font-bold text-primary-wh40k">
                  Per-player totals
                </h4>
                <p className="text-xs text-secondary-wh40k">
                  Select a player to see their sessions. Held counts unused
                  tokens at each session.
                </p>
                {perPlayer.length ? (
                  narrow ? (
                    <ul className="divide-y divide-(--card-border)">
                      {perPlayer.map((player) => (
                        <li key={player.playerId}>
                          <button
                            onClick={() => choosePlayer(player.playerId)}
                            type="button"
                            className="flex min-h-11 w-full items-center gap-2 rounded-lg py-2 text-left text-primary-wh40k hover:bg-(--hover-bg)"
                          >
                            <span className="min-w-0 flex-1">
                              <strong className="block text-sm wrap-anywhere">
                                <span className="sr-only">Sessions for </span>
                                {labelFor(player.displayName)}
                              </strong>
                              <span className="block text-xs text-secondary-wh40k">
                                {player.sessions}{' '}
                                {player.sessions === 1 ? 'session' : 'sessions'}{' '}
                                · {player.held} held
                              </span>
                            </span>
                            <span className="min-w-17 text-right text-sm font-semibold tabular-nums">
                              {player.spent} spent
                              <span
                                aria-hidden="true"
                                className="mt-1 block h-1 overflow-hidden rounded-full bg-(--hover-bg)"
                              >
                                <span
                                  className="block h-full rounded-full bg-(--accent)"
                                  style={{
                                    width:
                                      (100 * player.spent) /
                                        Math.max(1, perPlayer[0]?.spent ?? 1) +
                                      '%'
                                  }}
                                />
                              </span>
                            </span>
                            <ChevronRight aria-hidden="true" size={16} />
                          </button>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <DataTable
                      rows={perPlayer}
                      columns={perPlayerColumns}
                      rowKey={(p) => p.playerId}
                      stickyHeader
                      stickyFirstColumn
                      maxHeight="31rem"
                      empty={null}
                    />
                  )
                ) : (
                  <p className="text-sm text-secondary-wh40k">
                    No player sessions in this window.
                  </p>
                )}
              </section>
            ) : null}
          </div>
          <nav
            className="flex flex-wrap items-center gap-1 border-t border-(--card-border) pt-1"
            aria-label="After schedule"
          >
            <Jump to="setup">Settings</Jump>
            <Jump to="saved">Saved plans</Jump>
            {stages.length ? <Jump to="budget">Boss budget</Jump> : null}
          </nav>
        </div>
      </Panel>
      {stages.length ? (
        <div id="planner-budget" tabIndex={-1} className="scroll-mt-20">
          <BossFeasibilityTable
            sequence={stages}
            tokensSpendable={displayedPlan.tokens_remaining_spendable}
          />
          {sequenceBudget ? (
            <p className="px-1 pt-1.5 text-xs text-secondary-wh40k tabular-nums">
              Budget for all remaining stages ·{' '}
              {count(sequenceBudget.budgetTokens)} tokens with officer targets ·{' '}
              {count(sequenceBudget.modelEstimateTokens)} estimated
              {sequenceBudget.varianceTokens !== 0
                ? ' (' +
                  (sequenceBudget.varianceTokens > 0 ? '+' : '') +
                  count(sequenceBudget.varianceTokens) +
                  ')'
                : ''}
            </p>
          ) : null}
        </div>
      ) : null}
      {IS_DEV && showRaw ? (
        <pre className="max-h-80 overflow-auto rounded-lg border border-(--card-border) bg-(--card-bg) p-3 text-xs whitespace-pre-wrap text-secondary-wh40k wrap-anywhere">
          {rawPlanJson}
        </pre>
      ) : null}
    </div>
  )
}

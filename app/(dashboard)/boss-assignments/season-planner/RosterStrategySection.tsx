'use client'
import {
  useRef,
  useEffect,
  useState,
  type Dispatch,
  type SetStateAction
} from 'react'
import { ArrowRightLeft, Sparkles, Users, ChevronDown } from 'lucide-react'
import { Panel, Stat } from '@tacticus/ui-kit'
import { InlineAlert } from '@/app/components/ui/InlineAlert'
import {
  fieldClass,
  quietClass,
  accentSecondaryClass,
  primaryClass
} from './plan-controls'
import { compactSummaryMetric, parseBoundedIntInput } from './planner-format'
import type {
  RosterStrategyMember,
  RosterStrategyPayload,
  RosterStrategyOptimizerCandidate
} from './planner-types'
import RosterChanges from './RosterChanges'
import RosterOptimizerCard from './RosterOptimizerCard'
import InvestmentPrioritiesCard from './InvestmentPrioritiesCard'

type Destination = 'baseline' | 'comparison' | 'optimizer'
function show(target: HTMLElement | null) {
  target?.focus({ preventScroll: true })
  target?.scrollIntoView?.({ block: 'start' })
}
interface RosterStrategySectionProps {
  strategySeasonCount: number
  season: string
  onSeasonsChange: (count: number) => void
  setSwapOutgoingPlayerId: Dispatch<SetStateAction<string>>
  setSwapIncomingPlayerId: Dispatch<SetStateAction<string>>
  setSwapIncomingGuildFilter: Dispatch<SetStateAction<string>>
  runRosterStrategy: (options: { includeOptimizer: boolean }) => Promise<void>
  strategyLoading: boolean
  snapshotLoading: boolean
  displayedPlanSnapshotAt: string | null
  swapSimulationUnavailable: boolean
  loadingSavedPlanId: string | null
  strategyOptimizerRequested: boolean
  strategy: RosterStrategyPayload | null
  strategyError: string | null
  guildLabel: (guildCode: string) => string
  labelFor: (displayName: string | null | undefined) => string
  strategyTargetMembers: RosterStrategyMember[]
  strategyAllIncomingMembers: RosterStrategyMember[]
  strategyIncomingGuildOptions: Array<{
    guildCode: string
    optionLabel: string
  }>
  strategyIncomingMembers: RosterStrategyMember[]
  swapOutgoingPlayerId: string
  swapIncomingPlayerId: string
  swapIncomingGuildFilter: string
  clearSwapResult: () => void
}

export default function RosterStrategySection({
  strategySeasonCount,
  season,
  onSeasonsChange,
  setSwapOutgoingPlayerId,
  setSwapIncomingPlayerId,
  setSwapIncomingGuildFilter,
  runRosterStrategy,
  strategyLoading,
  snapshotLoading,
  displayedPlanSnapshotAt,
  swapSimulationUnavailable,
  loadingSavedPlanId,
  strategyOptimizerRequested,
  strategy,
  strategyError,
  guildLabel,
  labelFor,
  strategyTargetMembers,
  strategyAllIncomingMembers,
  strategyIncomingGuildOptions,
  strategyIncomingMembers,
  swapOutgoingPlayerId,
  swapIncomingPlayerId,
  swapIncomingGuildFilter,
  clearSwapResult
}: RosterStrategySectionProps) {
  const baseline = useRef<HTMLDivElement>(null)
  const notice = useRef<HTMLDivElement>(null)
  const comparison = useRef<HTMLDivElement>(null)
  const candidates = useRef<HTMLDivElement>(null)
  const choices = useRef<HTMLDivElement>(null)
  const priorities = useRef<HTMLDivElement>(null)
  const pending = useRef<Destination | null>(null)
  const [lastAction, setLastAction] = useState<Destination>('baseline')
  const trigger = useRef<HTMLElement | null>(null)
  const locked =
    strategyLoading ||
    snapshotLoading ||
    !displayedPlanSnapshotAt ||
    loadingSavedPlanId !== null
  const reset = () => {
    pending.current = null
    clearSwapResult()
  }
  const start = (to: Destination, button: HTMLElement) => {
    setLastAction(to)
    trigger.current = button
    pending.current = to
    void runRosterStrategy({ includeOptimizer: to === 'optimizer' })
  }
  useEffect(() => {
    if (strategyLoading || !pending.current) return
    const destination = pending.current
    pending.current = null
    if (
      document.activeElement !== document.body &&
      document.activeElement !== trigger.current
    )
      return
    if (strategyError) {
      trigger.current?.focus({ preventScroll: true })
      notice.current?.scrollIntoView?.({ block: 'nearest' })
      return
    }
    if (!strategy) return
    if (destination === 'comparison' && strategy.swap) show(comparison.current)
    else if (destination === 'optimizer') show(candidates.current)
    else show(baseline.current)
  }, [strategy, strategyLoading, strategyError])

  const review = (row: RosterStrategyOptimizerCandidate) => {
    reset()
    setSwapIncomingGuildFilter(row.candidateGuildCode)
    setSwapOutgoingPlayerId(row.replacedPlayerId)
    setSwapIncomingPlayerId(row.candidatePlayerId)
    show(choices.current)
  }
  const error = strategyError ? (
    <div ref={notice}>
      <InlineAlert
        tone="warning"
        title="Could not complete the projection"
        role="alert"
      >
        {strategyError}
      </InlineAlert>
    </div>
  ) : null
  const [firstSeason, ...otherSeasons] = strategy?.seasons ?? []
  const partnerCount = strategyAllIncomingMembers.length
  const windowLabel = firstSeason
    ? 'Season ' +
      firstSeason.season +
      (otherSeasons.length ? '–' + otherSeasons.at(-1)?.season : '')
    : ''
  return (
    <Panel
      className="@container/strategy [&_[tabindex='-1']]:rounded-lg [&_[tabindex='-1']:focus-visible]:outline-2 [&_[tabindex='-1']:focus-visible]:outline-offset-2 [&_[tabindex='-1']:focus-visible]:outline-(--primary)"
      aria-label="Roster strategy"
    >
      <div className="space-y-(--kit-gap)">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0">
            <h3 className="text-base font-bold text-primary-wh40k">
              Roster strategy
            </h3>
            <p className="text-xs leading-relaxed text-secondary-wh40k">
              Preview changes without moving any members.
            </p>
          </div>
          <div className="flex min-w-0 flex-1 basis-full flex-wrap items-end gap-2 @min-[48rem]/strategy:basis-auto @min-[48rem]/strategy:justify-end">
            <label className="min-w-0 flex-1 space-y-1 text-xs font-medium text-secondary-wh40k @min-[36rem]/strategy:max-w-44">
              <span>Seasons</span>
              <select
                className={fieldClass}
                value={strategySeasonCount}
                onChange={(event) => {
                  pending.current = null
                  onSeasonsChange(
                    parseBoundedIntInput(event.target.value, 1, 1, 5)
                  )
                }}
              >
                {[1, 2, 3, 4, 5].map((n) => (
                  <option value={n} key={n}>
                    {season ? 'S' + season : 'Selected'}
                    {n > 1 ? ' +' + (n - 1) : ''}
                  </option>
                ))}
              </select>
            </label>
            {!strategy && (
              <button
                type="button"
                className={accentSecondaryClass}
                onClick={(event) => start('baseline', event.currentTarget)}
                disabled={locked}
              >
                <Users size={16} aria-hidden="true" />
                {strategyLoading && !strategyOptimizerRequested
                  ? 'Loading…'
                  : 'Load Roster'}
              </button>
            )}
            <button
              type="button"
              className={
                quietClass +
                (!strategy ? ' w-full @min-[29rem]/strategy:w-auto' : '')
              }
              disabled={locked}
              onClick={(event) => start('optimizer', event.currentTarget)}
            >
              <Sparkles size={16} aria-hidden="true" />
              {strategyLoading && strategyOptimizerRequested
                ? 'Optimizing…'
                : 'Optimize Roster'}
            </button>
          </div>
        </div>
        {!strategy || lastAction !== 'comparison' ? error : null}
        {!strategy && !strategyLoading && !strategyError && (
          <p className="text-sm text-secondary-wh40k">
            Load the roster to review same-cluster members and hero upgrades.
            Optimize Roster ranks possible swaps.
          </p>
        )}
        {strategy && (
          <>
            <div
              ref={baseline}
              tabIndex={-1}
              className="space-y-2 border-t border-(--card-border) pt-2"
            >
              <div className="flex flex-wrap items-center justify-between gap-x-3">
                <div className="min-w-0 text-sm font-bold text-primary-wh40k">
                  <h4>Baseline projection</h4>
                  <p className="text-xs font-medium text-secondary-wh40k wrap-anywhere">
                    {guildLabel(strategy.targetGuildCode)} · {windowLabel}
                  </p>
                </div>
                <div className="flex flex-wrap gap-x-1">
                  {strategy.optimizer.length > 0 && (
                    <button
                      type="button"
                      onClick={() => show(candidates.current)}
                      className={linkClass}
                    >
                      Swaps · {strategy.optimizer.length}
                      <ChevronDown size={15} aria-hidden="true" />
                    </button>
                  )}
                  {strategy.investments.length > 0 && (
                    <button
                      type="button"
                      onClick={() => show(priorities.current)}
                      className={linkClass}
                    >
                      Upgrades · {strategy.investments.length}
                      <ChevronDown size={15} aria-hidden="true" />
                    </button>
                  )}
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2 rounded-lg bg-(--hover-bg) px-3 py-2 @min-[20rem]/strategy:grid-cols-[1fr_1fr_1fr_auto] @min-[36rem]/strategy:grid-cols-4">
                {compactSummaryMetric(strategy.baseline.aggregate).map(
                  (metric) => (
                    <Stat
                      key={metric.label}
                      label={metric.label}
                      value={metric.value}
                      size="lg"
                    />
                  )
                )}
              </div>
              {strategy.warnings.length > 0 && (
                <InlineAlert tone="warning" title="Projection notes">
                  {strategy.warnings.join(' ')}
                </InlineAlert>
              )}
            </div>
            <div
              className="space-y-2 border-t border-(--card-border) pt-2"
              ref={choices}
              role="region"
              aria-label="Choose members"
              tabIndex={-1}
            >
              <div className="flex flex-wrap items-center justify-between gap-x-2">
                <h4 className="text-sm font-bold text-primary-wh40k">
                  Cluster swap simulator
                </h4>
                {partnerCount > 0 && (
                  <span className="text-xs text-secondary-wh40k">
                    {partnerCount}{' '}
                    {partnerCount === 1 ? 'candidate' : 'candidates'}
                  </span>
                )}
              </div>
              <div className="grid grid-cols-1 gap-2 @min-[40rem]/strategy:grid-cols-3">
                <label className="min-w-0 space-y-1">
                  <span className="text-xs text-secondary-wh40k">
                    Current guild member
                  </span>
                  <select
                    value={swapOutgoingPlayerId}
                    onChange={(e) => {
                      setSwapOutgoingPlayerId(e.target.value)
                      reset()
                    }}
                    disabled={strategyTargetMembers.length === 0}
                    className={fieldClass}
                  >
                    {strategyTargetMembers.length === 0 && (
                      <option value="">No current guild members</option>
                    )}
                    {strategyTargetMembers.map((member) => (
                      <option key={member.playerId} value={member.playerId}>
                        {labelFor(member.displayName)}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="min-w-0 space-y-1">
                  <span className="text-xs text-secondary-wh40k">
                    Incoming guild
                  </span>
                  <select
                    value={swapIncomingGuildFilter}
                    onChange={(e) => {
                      setSwapIncomingGuildFilter(e.target.value)
                      setSwapIncomingPlayerId('')
                      reset()
                    }}
                    disabled={strategyIncomingGuildOptions.length === 0}
                    className={fieldClass}
                  >
                    <option value="all">
                      All cluster guilds · {strategyAllIncomingMembers.length}{' '}
                      members
                    </option>
                    {strategyIncomingGuildOptions.map((option) => (
                      <option key={option.guildCode} value={option.guildCode}>
                        {option.optionLabel}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="min-w-0 space-y-1">
                  <span className="text-xs text-secondary-wh40k">
                    Incoming cluster member
                  </span>
                  <select
                    value={swapIncomingPlayerId}
                    onChange={(e) => {
                      setSwapIncomingPlayerId(e.target.value)
                      reset()
                    }}
                    disabled={strategyIncomingMembers.length === 0}
                    className={fieldClass}
                  >
                    {strategyIncomingMembers.length === 0 && (
                      <option value="">No incoming cluster members</option>
                    )}
                    {strategyIncomingMembers.map((member) => (
                      <option key={member.playerId} value={member.playerId}>
                        {labelFor(member.displayName)} ·{' '}
                        {guildLabel(member.guildCode)}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="min-w-0 flex-1 basis-56 text-xs leading-relaxed text-secondary-wh40k">
                  {strategyTargetMembers.length === 0
                    ? 'No current guild members are available to swap.'
                    : !partnerCount
                      ? 'No incoming same-cluster members are available to simulate.'
                      : strategy.swap
                        ? 'Select a different pair to compare another move.'
                        : 'Select two members and simulate the swap.'}
                </p>
                <button
                  type="button"
                  className={
                    primaryClass + ' w-full @min-[26rem]/strategy:w-auto'
                  }
                  disabled={locked || swapSimulationUnavailable}
                  onClick={(event) => start('comparison', event.currentTarget)}
                >
                  <ArrowRightLeft size={16} aria-hidden="true" />
                  {strategyLoading && !strategyOptimizerRequested
                    ? 'Simulating…'
                    : 'Simulate Swap'}
                </button>
              </div>
            </div>
            {lastAction === 'comparison' ? error : null}
            {strategy.swap && (
              <div
                ref={comparison}
                role="region"
                aria-label="Swap result"
                tabIndex={-1}
              >
                <RosterChanges
                  swap={strategy.swap}
                  changePair={() => show(choices.current)}
                  guildLabel={guildLabel}
                  labelFor={labelFor}
                />
              </div>
            )}
            {!strategyLoading &&
              (strategy.optimizer.length > 0 || strategyOptimizerRequested) && (
                <div ref={candidates} tabIndex={-1}>
                  <RosterOptimizerCard
                    optimizer={strategy.optimizer}
                    guildLabel={guildLabel}
                    labelFor={labelFor}
                    onReview={review}
                    available={strategy.members}
                  />
                </div>
              )}
            <div ref={priorities} tabIndex={-1}>
              <InvestmentPrioritiesCard
                investments={strategy.investments}
                labelFor={labelFor}
              />
            </div>
          </>
        )}
      </div>
    </Panel>
  )
}
const linkClass =
  'inline-flex items-center justify-center min-h-11 gap-1 rounded-lg px-2 text-xs font-semibold text-primary-wh40k hover:bg-(--hover-bg) focus-visible:outline-2 focus-visible:outline-(--primary)'

'use client'

import type { Dispatch, SetStateAction } from 'react'
import { useId } from 'react'
import { RefreshCw, CalendarDays, Save } from 'lucide-react'
import { Panel } from '@tacticus/ui-kit'
import { BossPortrait } from '@/app/components/ui/BossPortrait'
import { InlineAlert } from '@/app/components/ui/InlineAlert'
import {
  validTime,
  validLookback,
  validSeason,
  fieldClass,
  quietClass,
  primaryClass,
  passName
} from './plan-controls'
import { formatNumber } from '@tacticus/app-core/formatters'
import { getBossDisplayName } from '@/app/lib/resolvers/boss-identity'
import type { PlanFromNowSnapshot } from '@/app/lib/boss-assignments/season-planner/snapshot-types'
import type { SeasonConfigInfo } from '@/app/(dashboard)/boss-playbooks/types'
import {
  IS_DEV,
  formatDateTime
} from '@/app/(dashboard)/boss-assignments/season-planner/planner-format'
import type { GeneratedSeasonPlanPayload } from '@/app/(dashboard)/boss-assignments/season-planner/planner-types'

interface PlannerInputsSectionProps {
  desktopMode?: boolean
  savedSeasons?: string[]
  editingPlanId?: string | null
  planningSnapshotAt?: string
  setSnapshotAt?: (value: string) => void
  snapshot: PlanFromNowSnapshot | null
  snapshotLoading: boolean
  snapshotError: string | null
  loadSnapshot: () => Promise<void>
  clearGeneratedPlanState: (options?: { clearSnapshot?: boolean }) => void
  selectedSeasonConfig: string
  setSelectedSeasonConfig: Dispatch<SetStateAction<string>>
  allSeasons: SeasonConfigInfo[]
  detectedConfigId: string | null
  season: string
  setSeason: Dispatch<SetStateAction<string>>
  liveConfigId?: string | null
  seasonConfigByNumber: Map<number, string>
  lookbackDays: string
  setLookbackDays: Dispatch<SetStateAction<string>>
  sessionsPerDay: number
  setSessionsPerDay: Dispatch<SetStateAction<number>>
  timeZone: string
  setTimeZone: Dispatch<SetStateAction<string>>
  timeZoneOptions: string[]
  generatePlan: () => Promise<void>
  planLoading: boolean
  loadingSavedPlanId: string | null
  canEdit: boolean
  saveLoading: boolean
  plan: GeneratedSeasonPlanPayload | null
  showRaw: boolean
  setShowRaw: Dispatch<SetStateAction<boolean>>
  planError: string | null
}

export default function PlannerInputsSection({
  desktopMode = false,
  savedSeasons = [],
  editingPlanId = null,
  planningSnapshotAt = '',
  setSnapshotAt,
  snapshot,
  snapshotLoading,
  snapshotError,
  loadSnapshot,
  clearGeneratedPlanState,
  selectedSeasonConfig,
  setSelectedSeasonConfig,
  allSeasons,
  detectedConfigId,
  season,
  setSeason,
  liveConfigId,
  seasonConfigByNumber,
  lookbackDays,
  setLookbackDays,
  sessionsPerDay,
  setSessionsPerDay,
  timeZone,
  setTimeZone,
  timeZoneOptions,
  generatePlan,
  planLoading,
  loadingSavedPlanId,
  canEdit,
  saveLoading,
  plan,
  showRaw,
  setShowRaw,
  planError
}: PlannerInputsSectionProps) {
  const badLookback = !validLookback(lookbackDays)
  const badSeason = !validSeason(season)
  const badTime = desktopMode && !validTime(planningSnapshotAt)
  const member = desktopMode && !canEdit
  const canGenerate =
    !badLookback &&
    !badSeason &&
    !badTime &&
    !saveLoading &&
    !planLoading &&
    !loadingSavedPlanId &&
    !snapshotLoading &&
    !!snapshot
  const boss = snapshot?.encounters.main
  const name = boss ? getBossDisplayName(boss.bossName) : ''
  const hp =
    boss && boss.maxHp > 0
      ? Math.min(100, Math.max(0, (boss.remainingHp / boss.maxHp) * 100))
      : null
  const field = 'min-w-0 space-y-1 text-xs font-medium text-secondary-wh40k'
  const message = 'mt-1 block text-xs font-medium text-primary-wh40k'
  const errorId = useId()
  return (
    <Panel className="@container/inputs" aria-label="Plan settings">
      <div className="space-y-(--kit-gap)">
        {!member && (
          <div className="flex items-center gap-2.5">
            {snapshot && boss ? (
              <div
                data-testid="snapshot-panel"
                data-snapshot-at={snapshot.snapshotAt}
                className="flex min-w-0 flex-1 items-center gap-3"
              >
                <div aria-hidden="true" className="shrink-0">
                  <BossPortrait
                    size="medium"
                    bossName={name}
                    className="size-14! @min-[32rem]/inputs:size-16!"
                  />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="font-mono text-micro font-semibold uppercase tracking-[0.08em] text-secondary-wh40k">
                    Season {snapshot.season} · {snapshot.stageCode} ·{' '}
                    {passName(snapshot.loopIndex)}
                  </p>
                  <div className="mt-0.5 flex min-w-0 flex-wrap items-center justify-between gap-x-2">
                    <strong className="text-base leading-snug text-primary-wh40k wrap-anywhere">
                      {name}
                    </strong>
                    <span className="font-mono text-xs text-secondary-wh40k tabular-nums">
                      {hp === null
                        ? 'Health unavailable'
                        : formatNumber(boss.remainingHp) +
                          ' / ' +
                          formatNumber(boss.maxHp) +
                          ' HP'}
                    </span>
                  </div>
                  {hp !== null ? (
                    <div
                      aria-hidden="true"
                      className="mt-1 h-1.5 overflow-hidden rounded-full bg-(--surface-well)"
                    >
                      <div
                        className="h-full rounded-full bg-(--accent)"
                        style={{ width: hp + '%' }}
                      />
                    </div>
                  ) : null}
                  <p className="mt-1 text-xs text-secondary-wh40k">
                    Snapshot ·{' '}
                    {formatDateTime(snapshot.snapshotAt, timeZone, true)}{' '}
                    {timeZone}
                  </p>
                </div>
              </div>
            ) : (
              <div
                role="status"
                className="min-w-0 flex-1 text-sm text-secondary-wh40k"
              >
                {snapshotLoading
                  ? 'Loading the raid snapshot…'
                  : snapshotError || 'Enter a season to see its opening stage.'}
              </div>
            )}
            <button
              type="button"
              className={quietClass + ' @min-[44rem]/inputs:self-start'}
              aria-label={
                snapshotLoading ? 'Refreshing snapshot' : 'Refresh snapshot'
              }
              title="Refresh snapshot"
              disabled={snapshotLoading || badSeason || badTime || saveLoading}
              onClick={() => void loadSnapshot()}
            >
              <RefreshCw
                aria-hidden="true"
                size={17}
                className={snapshotLoading ? 'motion-safe:animate-spin' : ''}
              />
              <span className="@max-[34rem]/inputs:sr-only">
                {snapshotLoading ? 'Refreshing…' : 'Refresh'}
              </span>
            </button>
          </div>
        )}
        {!!snapshot?.warnings?.length && (
          <InlineAlert tone="warning" title="Snapshot notes">
            {snapshot.warnings.join(' · ')}
          </InlineAlert>
        )}
        {desktopMode && canEdit ? (
          <label className={'block ' + field}>
            <span>Snapshot time (UTC)</span>
            <input
              className={fieldClass}
              aria-label="Snapshot time (UTC)"
              value={planningSnapshotAt}
              aria-invalid={badTime}
              aria-describedby={badTime ? errorId + '-time' : undefined}
              onChange={(event) => {
                clearGeneratedPlanState()
                setSnapshotAt?.(event.target.value)
              }}
              placeholder="Use current time"
            />
            {badTime ? (
              <span id={errorId + '-time'} className={message} role="alert">
                Enter an ISO timestamp such as 2026-07-03T12:00:00Z or leave
                blank.
              </span>
            ) : null}
          </label>
        ) : null}
        <div
          className={
            'grid min-w-0 grid-cols-2 items-start gap-2 ' +
            (member
              ? ''
              : '@min-[44rem]/inputs:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(0,2fr)]')
          }
        >
          <label className={field}>
            <span>{desktopMode ? 'Saved season' : 'Season (optional)'}</span>
            {desktopMode ? (
              <select
                className={fieldClass}
                aria-label="Saved season"
                value={season}
                onChange={(event) => {
                  clearGeneratedPlanState({ clearSnapshot: true })
                  setSnapshotAt?.('')
                  setSeason(event.target.value)
                  const config = seasonConfigByNumber.get(
                    Number(event.target.value)
                  )
                  if (config) setSelectedSeasonConfig(config)
                }}
              >
                {savedSeasons.map((value) => (
                  <option key={value} value={value}>
                    {value}
                  </option>
                ))}
              </select>
            ) : (
              <input
                className={fieldClass}
                inputMode="numeric"
                value={season}
                placeholder="Latest"
                aria-invalid={badSeason}
                aria-describedby={badSeason ? errorId + '-season' : undefined}
                onChange={(event) => {
                  const raw = event.target.value.trim()
                  clearGeneratedPlanState({ clearSnapshot: true })
                  setSeason(raw)
                  if (!raw)
                    setSelectedSeasonConfig(
                      liveConfigId ?? detectedConfigId ?? 'current'
                    )
                  else if (validSeason(raw)) {
                    const config = seasonConfigByNumber.get(Number(raw))
                    if (config) setSelectedSeasonConfig(config)
                  }
                }}
              />
            )}
            {badSeason ? (
              <span id={errorId + '-season'} className={message} role="alert">
                Enter a positive whole season number or leave blank.
              </span>
            ) : null}
          </label>
          {!member ? (
            <>
              <label className={field}>
                <span>Boss rotation</span>
                <select
                  disabled={desktopMode}
                  className={fieldClass}
                  value={selectedSeasonConfig}
                  aria-label="Boss rotation"
                  onChange={(event) => {
                    clearGeneratedPlanState({ clearSnapshot: true })
                    setSelectedSeasonConfig(event.target.value)
                  }}
                >
                  {selectedSeasonConfig === 'current' ? (
                    <option value="current">Automatic</option>
                  ) : null}
                  {allSeasons.map((rotation) => (
                    <option key={rotation.id} value={rotation.id}>
                      Rotation {rotation.index}
                      {rotation.id === detectedConfigId ? ' · Detected' : ''}
                    </option>
                  ))}
                </select>
              </label>
              <label className={field}>
                <span>Lookback days</span>
                <input
                  className={fieldClass}
                  aria-label="Lookback days"
                  inputMode="numeric"
                  value={lookbackDays}
                  aria-invalid={badLookback}
                  aria-describedby={badLookback ? errorId + '-days' : undefined}
                  onChange={(event) => {
                    clearGeneratedPlanState()
                    setLookbackDays(event.target.value)
                  }}
                />
                {badLookback ? (
                  <span className={message} role="alert" id={errorId + '-days'}>
                    Use 1 to 180 whole days.
                  </span>
                ) : null}
              </label>
              <label className={field}>
                <span>Sessions/day</span>
                <select
                  className={fieldClass}
                  value={sessionsPerDay}
                  aria-label="Sessions/day"
                  onChange={(event) => {
                    clearGeneratedPlanState()
                    setSessionsPerDay(Number(event.target.value))
                  }}
                >
                  {[1, 2, 3].map((value) => (
                    <option key={value} value={value}>
                      {value}
                    </option>
                  ))}
                </select>
              </label>
            </>
          ) : null}
          <label
            className={
              field +
              (member ? '' : ' col-span-2 @min-[44rem]/inputs:col-span-1')
            }
          >
            <span>Time zone</span>
            <select
              className={fieldClass}
              aria-label="Time zone"
              value={timeZone}
              onChange={(event) => {
                if (!member) clearGeneratedPlanState()
                setTimeZone(event.target.value)
              }}
            >
              {timeZoneOptions.map((zone) => (
                <option key={zone} value={zone}>
                  {zone}
                </option>
              ))}
            </select>
          </label>
        </div>
        {!member ? (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              className={primaryClass + ' flex-1 @min-[32rem]/inputs:flex-none'}
              onClick={() => void generatePlan()}
              disabled={!canGenerate}
            >
              <CalendarDays aria-hidden="true" size={16} />
              {planLoading ? 'Generating…' : 'Generate Plan'}
            </button>
            {canEdit && !plan ? (
              <button type="button" className={quietClass} disabled>
                <Save size={16} aria-hidden="true" />
                {editingPlanId ? 'Save Changes' : 'Save Plan'}
              </button>
            ) : null}
            {IS_DEV && plan ? (
              <label className="inline-flex min-h-11 items-center gap-2 text-xs text-secondary-wh40k">
                <input
                  type="checkbox"
                  className="size-6"
                  checked={showRaw}
                  onChange={(event) => setShowRaw(event.target.checked)}
                />
                Show raw JSON
              </label>
            ) : null}
          </div>
        ) : null}
        {editingPlanId ? (
          <p className="text-xs font-semibold text-primary-wh40k">
            Editing a saved plan. Generate again to apply new settings.
          </p>
        ) : null}
        {planError ? (
          <div
            role="alert"
            aria-label="Season plan generation error"
            className="text-sm font-medium text-primary-wh40k"
          >
            {planError}
          </div>
        ) : null}
      </div>
    </Panel>
  )
}

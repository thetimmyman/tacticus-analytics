'use client'

import { RotateCw } from 'lucide-react'
import { formatDamage, formatNumber } from '@tacticus/app-core/formatters'
import type { Rarity } from '@tacticus/app-core/rarity-utils'
import { PageHeader, Panel, Stat } from '@tacticus/ui-kit'
import { RarityFilterControls } from '@/app/components/filters/RarityFilterControls'
import type { LapLedgerRow } from './model'
import type { LapLedgerState } from './LapLedger'

interface CommandCenterHeaderProps {
  actions?: React.ReactNode
  guild: string
  selectedSeason: string
  isLatestSeason: boolean
  totalDamage: number | undefined
  damageUnavailable: boolean
  retryDamage: () => void
  laps: LapLedgerRow[]
  lapState: LapLedgerState
  tokensUnavailable: boolean
  availableRarities: Rarity[]
  selectedRarities: Rarity[]
  setSelectedRarities: (rarities: Rarity[]) => void
}

function ReportJump() {
  return (
    <select
      aria-label="Jump to report"
      defaultValue=""
      className="min-h-11 w-full min-w-0 flex-1 sm:flex-initial rounded-lg border border-(--card-border) bg-(--dropdown-bg-solid) px-3 text-sm font-medium text-primary-wh40k sm:w-auto"
      onChange={(event) => {
        const control = event.currentTarget
        const section = document.getElementById(control.value)
        control.value = ''
        section?.focus({ preventScroll: true })
        section?.scrollIntoView({ block: 'start' })
      }}
    >
      <option value="" disabled>
        Jump to report
      </option>
      <option value="raid-laps">Lap results</option>
      <option value="raid-targets">Bosses and primes</option>
      <option value="raid-charts">Damage and tokens</option>
      <option value="raid-analysis">Lap analysis</option>
      <option value="raid-trends">Boss trends</option>
      <option value="raid-log">Battle log</option>
    </select>
  )
}

// A small companion to the exact values in the ledger. Keep missing bars empty
// and outline the lap in progress rather than ranking it against complete laps.
function RecentLaps({
  laps,
  latest
}: {
  laps: LapLedgerRow[]
  latest: boolean
}) {
  const rows = laps.slice(-12)
  const most = Math.max(...rows.map((row) => row.totalDamage ?? 0))
  if (rows.length < 2 || most <= 0) return null
  return (
    <div aria-hidden className="min-w-0 text-right">
      <div className="flex h-10 items-end justify-end gap-1">
        {rows.map((row) => (
          <div
            key={row.lap}
            className={`w-3 max-w-5 flex-1 rounded-t-sm ${latest && row.isCurrent ? 'border border-(--primary) bg-[color-mix(in_srgb,var(--primary)_20%,transparent)]' : 'bg-linear-to-t/srgb from-(--cta-from) to-(--cta-to)'}`}
            style={{
              height: `${(100 * (row.totalDamage ?? 0)) / most}%`,
              visibility: row.totalDamage ? 'visible' : 'hidden'
            }}
          />
        ))}
      </div>
      <span className="mt-1 block font-mono text-micro uppercase tracking-[0.06em] text-secondary-wh40k">
        Damage by lap
      </span>
    </div>
  )
}

export function CommandCenterHeader({
  actions,
  guild,
  selectedSeason,
  isLatestSeason,
  totalDamage,
  damageUnavailable,
  retryDamage,
  laps,
  lapState,
  tokensUnavailable,
  availableRarities,
  selectedRarities,
  setSelectedRarities
}: CommandCenterHeaderProps) {
  const last = lapState === 'ready' ? laps.at(-1) : undefined
  const missing =
    lapState === 'loading'
      ? 'Loading…'
      : lapState === 'unavailable'
        ? 'Unavailable'
        : '—'
  return (
    <>
      <PageHeader
        title="Command Center"
        kicker={
          <span className="wrap-anywhere">
            {guild} · Season {selectedSeason}
          </span>
        }
        actions={
          <>
            <ReportJump />
            {actions}
          </>
        }
        className="mb-0"
      />
      <Panel as="section" aria-label="Raid season summary" flush>
        <div className="grid items-center gap-(--kit-gap) bg-linear-to-br from-[color-mix(in_srgb,var(--primary)_9%,transparent)] to-transparent p-(--kit-pad) lg:grid-cols-[2fr_3fr]">
          <div className="flex min-w-0 items-center justify-between gap-2 lg:pr-3">
            <div className="min-w-0">
              <span className="block font-mono text-micro font-semibold uppercase tracking-[0.08em] text-secondary-wh40k">
                Season damage
              </span>
              {typeof totalDamage === 'number' ? (
                <strong className="block text-2xl font-bold tabular-nums tracking-tight text-primary-wh40k sm:text-3xl">
                  {totalDamage === 0 ? '0' : formatDamage(totalDamage, 2)}
                </strong>
              ) : damageUnavailable ? (
                <div className="flex items-center gap-2 font-semibold">
                  Unavailable{' '}
                  <button
                    className="inline-flex size-11 items-center justify-center rounded-lg border border-(--card-border) hover:bg-(--hover-bg)"
                    aria-label="Retry season damage"
                    onClick={retryDamage}
                    type="button"
                  >
                    <RotateCw size={16} aria-hidden />
                  </button>
                </div>
              ) : (
                <span className="block text-base font-medium">Loading…</span>
              )}
              <span className="block text-xs text-secondary-wh40k">
                All rarities
              </span>
            </div>
            {last && <RecentLaps laps={laps} latest={isLatestSeason} />}
          </div>
          <div className="grid grid-cols-3 items-end gap-2 border-(--card-border) max-lg:border-t max-lg:pt-2 lg:border-l lg:pl-5">
            <Stat
              size="lg"
              label={isLatestSeason ? 'Current lap' : 'Last lap'}
              value={last?.lap ?? missing}
            />
            <Stat
              size="lg"
              label="Bosses hit"
              value={
                last?.bossesInLap
                  ? `${last.bossesHit} of ${last.bossesInLap}`
                  : missing
              }
            />
            <Stat
              size="lg"
              label="Lap tokens"
              value={
                tokensUnavailable
                  ? 'Unavailable'
                  : last?.tokens != null
                    ? formatNumber(last.tokens, 0)
                    : missing
              }
            />
          </div>
        </div>
        <div className="border-t border-(--card-border) bg-(--surface-well) px-(--kit-pad) py-2">
          <RarityFilterControls
            label="Token and target filters"
            availableRarities={availableRarities}
            selectedRarities={selectedRarities}
            defaultRarities={['Legendary', 'Mythic']}
            onChange={(next) =>
              setSelectedRarities(next.length ? next : ['Legendary', 'Mythic'])
            }
          />
        </div>
      </Panel>
    </>
  )
}

'use client'

import { useState, type RefObject } from 'react'
import { Check, ChevronDown, RotateCcw } from 'lucide-react'
import { BossPortrait } from '@/app/components/ui/BossPortrait'
import { getBossDisplayName } from '@/app/lib/resolvers/boss-identity'
import type {
  SeasonPerformance,
  SeasonSummary
} from '@/app/lib/player-stats/damage-history'
import { precise } from './report-values'
import { seasonTimeline } from './season-history'
import { SeasonPlot, SeriesMark } from './SeasonPlot'

interface DamageRows {
  seasons: SeasonSummary[]
  breakdown: SeasonPerformance[]
}

function bossOptions(breakdown: SeasonPerformance[]) {
  const totals = new Map<string, number>()
  for (const row of breakdown)
    totals.set(
      row.boss_type,
      (totals.get(row.boss_type) ?? 0) + row.total_damage
    )
  return Array.from(totals, ([raw, total]) => ({
    raw,
    name: getBossDisplayName(raw),
    total
  }))
    .sort((a, b) => b.total - a.total || a.name.localeCompare(b.name))
    .map((boss, index) => ({ ...boss, index, key: 'target' + index }))
}

function Target({ raw }: { raw: string }) {
  return (
    <>
      <span aria-hidden className="shrink-0">
        <BossPortrait bossName={raw} size="small" variant="thumbnail" />
      </span>
      <span className="min-w-0 wrap-anywhere">{getBossDisplayName(raw)}</span>
    </>
  )
}

const colors = [
  'var(--accent)',
  'var(--text-primary)',
  'var(--success)',
  'var(--danger)',
  'var(--text-secondary)'
]
const patterns = [undefined, '8 4', '2 3', '9 3 2 3', '10 4 4 4', '4 4']

export function BossHistory({ seasons, breakdown }: DamageRows) {
  const bosses = bossOptions(breakdown)
  const [choice, setChoice] = useState<string[] | null>(null)
  const selected = choice ?? bosses.slice(0, 2).map((b) => b.raw)
  const shown = bosses.filter((boss) => selected.includes(boss.raw))
  const timeline = seasonTimeline([...seasons].reverse())
  const points = timeline.map(({ period, season, row }) => {
    const values: Record<string, number | null> = {}
    for (const boss of shown) {
      const result =
        row &&
        breakdown.find(
          (b) => b.season === row.season && b.boss_type === boss.raw
        )
      values[boss.key] = result?.avg_damage ?? null
    }
    return { season, period, values, ...values }
  })
  const series = shown.map(({ key, name, index: i }) => ({
    key,
    name,
    color: colors[i % colors.length],
    dash: patterns[i % patterns.length]
  }))
  return (
    <section className="min-w-0 rounded-xl border border-(--card-border) bg-(--card-bg) p-(--kit-pad)">
      <div className="flex flex-wrap items-center justify-between gap-x-2">
        <h4 className="text-base font-semibold">Avg Damage by Boss</h4>
        {bosses.length > 0 && (
          <button
            type="button"
            onClick={() => setChoice(null)}
            className="inline-flex min-h-11 items-center gap-1 rounded-lg px-2 text-xs font-semibold hover:bg-(--hover-bg)"
          >
            <RotateCcw className="size-3.5" aria-hidden />
            Reset bosses
          </button>
        )}
      </div>
      {bosses.length === 0 ? (
        <p className="mt-1 text-sm text-secondary-wh40k">
          There are no target details for these attacks.
        </p>
      ) : (
        <>
          <p className="mb-2 text-xs text-secondary-wh40k">
            Choose targets to compare. We start with the two highest damage
            totals.
          </p>
          <div
            role="group"
            aria-label="Bosses to compare"
            className="grid min-w-0 grid-cols-2 gap-1.5 sm:grid-cols-3 xl:grid-cols-5"
          >
            {bosses.map(({ raw, name }) => {
              const active = selected.includes(raw)
              return (
                <button
                  key={raw}
                  type="button"
                  aria-label={name}
                  aria-pressed={active}
                  onClick={() =>
                    setChoice(
                      active
                        ? selected.filter((target) => target !== raw)
                        : [...selected, raw]
                    )
                  }
                  className="inline-flex min-h-11 min-w-0 max-w-full items-center gap-1.5 rounded-lg border border-(--card-border) p-1.5 text-left text-xs font-semibold hover:bg-(--hover-bg) aria-pressed:border-(--accent) aria-pressed:bg-(--hover-bg) sm:text-sm"
                >
                  <Target raw={raw} />
                  <span
                    className={
                      'ml-auto flex size-4 shrink-0 items-center justify-center rounded border ' +
                      (active
                        ? 'border-(--accent) bg-(--accent) text-on-accent-wh40k'
                        : 'border-(--text-secondary)')
                    }
                  >
                    {active && <Check aria-hidden size={12} strokeWidth={3} />}
                  </span>
                </button>
              )
            })}
          </div>
          <div role="status" aria-live="polite" className="mt-3">
            {shown.length > 0 ? (
              <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
                {series.map((s) => (
                  <span
                    className="inline-flex items-center gap-1.5 wrap-anywhere"
                    key={s.key}
                  >
                    <SeriesMark color={s.color} dash={s.dash} />
                    {s.name}
                  </span>
                ))}
              </div>
            ) : (
              <p className="text-sm text-secondary-wh40k">
                Choose at least one boss to see damage by season.
              </p>
            )}
          </div>
          {shown.length > 0 && (
            <>
              {seasons.length > 1 && (
                <SeasonPlot
                  points={points}
                  unit="damage"
                  lines={series}
                  height={230}
                />
              )}
              <details
                className="group mt-1"
                open={seasons.length === 1 || undefined}
              >
                <summary className="flex min-h-11 cursor-pointer items-center gap-2 rounded-lg text-sm font-semibold hover:bg-(--hover-bg)">
                  <ChevronDown
                    className="size-4 group-open:rotate-180"
                    aria-hidden
                  />
                  Exact averages by season
                </summary>
                <div className="grid gap-x-5 sm:grid-cols-2 xl:grid-cols-3">
                  {points
                    .filter((point) =>
                      seasons.some((row) => 'S' + row.season === point.season)
                    )
                    .reverse()
                    .map((point) => (
                      <div
                        className="min-w-0 border-t border-(--card-border) py-2 text-sm"
                        key={point.season}
                      >
                        <h5 className="font-semibold">{point.season}</h5>
                        <dl>
                          {shown.map((boss) => (
                            <div
                              key={boss.key}
                              className="flex justify-between gap-2 py-0.5"
                            >
                              <dt className="wrap-anywhere text-secondary-wh40k">
                                {boss.name}
                              </dt>
                              <dd className="font-medium tabular-nums">
                                {precise(point.values[boss.key])}
                              </dd>
                            </div>
                          ))}
                        </dl>
                      </div>
                    ))}
                </div>
              </details>
            </>
          )}
        </>
      )}
    </section>
  )
}

export function DamageDetails({
  seasons,
  breakdown,
  selected,
  latestDetails
}: DamageRows & {
  selected?: string
  latestDetails: RefObject<HTMLDetailsElement | null>
}) {
  return (
    <section className="min-w-0 rounded-xl border border-(--card-border) bg-(--card-bg) p-(--kit-pad)">
      <h4 className="text-base font-semibold">Season Details</h4>
      <p className="mb-2 mt-1 text-xs text-secondary-wh40k">
        Open a season to see the best hit on each target. The top target has the
        most total damage.
      </p>
      {seasons.map((row) => {
        const bosses = breakdown
          .filter((b) => b.season === row.season)
          .sort((a, b) => b.total_damage - a.total_damage)
        return (
          <details
            ref={row === seasons[0] ? latestDetails : undefined}
            key={row.season}
            className="group min-w-0 border-t border-(--card-border) py-1"
          >
            <summary className="grid scroll-mt-24 min-h-11 cursor-pointer list-none grid-cols-[1fr_auto] items-center gap-x-2 gap-y-1 rounded-md py-1.5 text-sm hover:bg-(--hover-bg) md:grid-cols-[0.65fr_2.3fr_2fr_auto] [&::-webkit-details-marker]:hidden">
              <span className="font-semibold">
                S{row.season}
                {selected === row.season && (
                  <span className="ml-1 text-xs font-normal text-secondary-wh40k">
                    Selected
                  </span>
                )}
              </span>
              <span className="col-span-full grid grid-cols-[1.15fr_1fr_0.65fr] items-baseline gap-1 tabular-nums md:col-span-1">
                <span>
                  <span className="block text-xs text-secondary-wh40k">
                    Total
                  </span>
                  {precise(row.total_damage)}
                </span>
                <span>
                  <span className="block text-xs text-secondary-wh40k">
                    Per attack
                  </span>
                  {precise(row.avg_damage_per_attack)}
                </span>
                <span>
                  <span className="block text-xs text-secondary-wh40k">
                    Attacks
                  </span>
                  {precise(row.total_attacks)}
                </span>
              </span>
              <span className="col-span-full flex min-w-0 items-center gap-2 md:col-span-1">
                {row.best_boss && (
                  <>
                    <span aria-hidden className="shrink-0">
                      <BossPortrait
                        bossName={row.best_boss}
                        size="small"
                        variant="thumbnail"
                      />
                    </span>
                    <span className="min-w-0 wrap-anywhere">
                      <span className="block text-xs text-secondary-wh40k">
                        Top of {row.bosses_fought} ·{' '}
                        {precise(row.best_boss_damage)}
                      </span>
                      {getBossDisplayName(row.best_boss)}
                    </span>
                  </>
                )}
              </span>
              <ChevronDown
                className="col-start-2 row-start-1 size-4 group-open:rotate-180 md:col-start-4"
                aria-hidden
              />
            </summary>
            <ul className="grid gap-2 pb-3 sm:grid-cols-2 xl:grid-cols-3">
              {bosses.map((boss) => (
                <li
                  key={boss.boss_type}
                  className="rounded-lg border border-(--card-border) p-2.5 text-sm"
                >
                  <div className="flex items-center gap-2 font-semibold">
                    <Target raw={boss.boss_type} />
                  </div>
                  <dl className="mt-1.5 grid grid-cols-2 gap-2 tabular-nums">
                    {[
                      ['Attacks', boss.total_attacks],
                      ['Total damage', boss.total_damage],
                      ['Per attack', boss.avg_damage],
                      ['Best hit', boss.best_damage]
                    ].map(([label, v]) => (
                      <div key={label}>
                        <dt className="text-xs text-secondary-wh40k">
                          {label}
                        </dt>
                        <dd className="font-medium">
                          {typeof v === 'number' ? precise(v) : '—'}
                        </dd>
                      </div>
                    ))}
                  </dl>
                </li>
              ))}
            </ul>
            {bosses.length === 0 && (
              <p className="py-2 text-sm text-secondary-wh40k">
                No target details are available for S{row.season}.
              </p>
            )}
          </details>
        )
      })}
    </section>
  )
}

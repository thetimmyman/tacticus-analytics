'use client'
import { useState } from 'react'
import { Check, ChevronDown, ChartNoAxesColumn } from 'lucide-react'
import type { TeamComposition } from '@tacticus/app-core/meta-analysis.types'
import { MetricBar } from '@/app/components/ui/MetricBar'
import { assessCategories, categoryLabels } from '../_utils/analysis'
import { measured } from './TeamMeasures'

const decimal = new Intl.NumberFormat('en-US', { maximumFractionDigits: 1 })

export function MultiTeamComparison({ rows }: { rows: TeamComposition[] }) {
  const categories = [...new Set(rows.flatMap(categoryLabels))].sort()
  const [selected, setSelected] = useState<string[]>([])
  const active = selected.filter((team) => categories.includes(team))
  if (categories.length < 2) return null
  const scores = assessCategories(active, rows).sort(
    (a, b) => b.avgDamage - a.avgDamage
  )
  const first = scores[0],
    second = scores[1]
  const best = first?.avgDamage ?? 0
  const ties = scores.filter((row) => row.avgDamage === best)
  const coverage = scores.reduce((sum, row) => sum + row.knownAttacks, 0)
  return (
    <details className="group rounded-lg border border-(--card-border) bg-(--bg-secondary)">
      <summary className="flex min-h-12 cursor-pointer list-none items-center gap-2 rounded-lg px-3 text-sm font-semibold hover:inset-ring-1 [&::-webkit-details-marker]:hidden">
        <ChartNoAxesColumn aria-hidden className="size-4" />
        Compare categories
        {!!active.length && (
          <span className="text-xs text-secondary-wh40k">
            {active.length}/4
          </span>
        )}
        <ChevronDown
          aria-hidden
          className="ml-auto size-4 group-open:rotate-180"
        />
      </summary>
      <div className="space-y-2 border-t border-(--card-border) p-3">
        <p className="text-sm text-secondary-wh40k">
          Choose two to four categories. Comparison includes every returned
          lineup for this encounter, even if you’ve filtered the list.
        </p>
        <div
          role="group"
          aria-label="Compare up to four categories"
          className="flex flex-wrap gap-1.5"
        >
          {categories.map((name) => {
            const on = active.includes(name)
            return (
              <button
                key={name}
                type="button"
                aria-pressed={on}
                disabled={!on && active.length >= 4}
                onClick={() =>
                  setSelected(
                    on
                      ? active.filter((team) => team !== name)
                      : [...active, name]
                  )
                }
                className={
                  'inline-flex min-h-11 min-w-11 items-center gap-1 rounded-lg border px-2.5 text-sm font-semibold wrap-anywhere disabled:opacity-50 enabled:hover:inset-ring-1 ' +
                  (on
                    ? 'border-(--accent) bg-[color-mix(in_srgb,var(--accent)_12%,transparent)]'
                    : 'border-(--card-border)')
                }
              >
                {on && <Check aria-hidden className="size-4 shrink-0" />}
                {name}
              </button>
            )
          })}
          {!!active.length && (
            <button
              type="button"
              onClick={() => setSelected([])}
              className="min-h-11 rounded-lg px-3 text-sm font-semibold text-secondary-wh40k hover:inset-ring-1"
            >
              Clear comparison
            </button>
          )}
        </div>
        <p role="status" className="text-sm font-semibold">
          {first && second
            ? ties.length > 1
              ? ties.map((row) => row.category).join(' and ') +
                ' share the highest average.'
              : first.category +
                ' leads ' +
                second.category +
                ' by ' +
                measured(best - second.avgDamage) +
                ' damage per battle.'
            : active.length === 1
              ? 'Choose one more category to compare.'
              : null}
        </p>
        {first && second && (
          <>
            <div className="divide-y divide-(--card-border) rounded-lg border border-(--card-border) bg-(--card-bg)">
              {scores.map((row) => (
                <MetricBar
                  key={row.category}
                  label={row.category}
                  value={best > 0 ? (row.avgDamage / best) * 100 : 0}
                  meta={
                    row.count +
                    (row.count === 1 ? ' lineup' : ' lineups') +
                    ' · ' +
                    measured(row.attacks) +
                    ' battles'
                  }
                  stats={[
                    {
                      key: 'average',
                      label: 'Avg. damage',
                      value: measured(row.avgDamage)
                    },
                    ...(coverage
                      ? [
                          {
                            key: 'score',
                            label: 'Stability / 100',
                            value:
                              row.stability === null
                                ? '—'
                                : decimal.format(row.stability)
                          },
                          {
                            key: 'measured',
                            label: 'Scored battles',
                            value: measured(row.knownAttacks)
                          }
                        ]
                      : [])
                  ]}
                />
              ))}
            </div>
            <p className="text-xs leading-relaxed text-secondary-wh40k">
              Bars compare average damage with the highest selected average.
              Each lineup is weighted by battles.{' '}
              {coverage
                ? 'Stability uses only lineups with a reported variation.'
                : 'The source did not report variation for these lineups.'}{' '}
              A lineup with multiple categories counts in each one.
            </p>
          </>
        )}
      </div>
    </details>
  )
}

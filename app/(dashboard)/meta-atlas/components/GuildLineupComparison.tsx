'use client'

import { useId, useState } from 'react'
import { ModalShell } from '@/app/components/ui/ModalShell'
import {
  compareGuildUnits,
  type GuildEncounter,
  type GuildLineup
} from '../utils/guild-results'
import type { HeroMapping } from '../utils/hero-mapping'
import { AtlasLineup } from './AtlasLineup'

const numeric = new Intl.NumberFormat('en-US', { maximumFractionDigits: 1 })

export function resultNumber(value: number | null, percent = false) {
  return value == null ? '—' : numeric.format(value) + (percent ? '%' : '')
}

const measures = [
  ['avgDamage', 'Average', false],
  ['maxDamage', 'Highest', false],
  ['battleCount', 'Battles', false],
  ['winRate', 'Finish rate', true],
  ['consistency', 'Variation', true]
] as const

function damageDifference(a: GuildLineup, b: GuildLineup) {
  if (a.avgDamage == null || b.avgDamage == null) return 'No average to compare'
  const delta = b.avgDamage - a.avgDamage
  if (delta === 0) return 'Both lineups averaged the same damage.'
  return (
    (delta > 0 ? 'B' : 'A') +
    ' averaged ' +
    resultNumber(Math.abs(delta)) +
    ' more damage per battle.'
  )
}

export function GuildLineupComparison({
  fight,
  season,
  heroMappings,
  close
}: {
  fight: GuildEncounter
  season: string
  heroMappings: Map<string, HeroMapping>
  close: () => void
}) {
  const id = useId()
  const [pair, setPair] = useState<[number, number]>([0, 1])
  const a = fight.rows[pair[0]],
    b = fight.rows[pair[1]]
  if (!a || !b) return null
  const units = compareGuildUnits(a, b)
  const change = (slot: number, value: number) => {
    if (pair[1 - slot] === value) setPair([pair[1], pair[0]])
    else setPair(slot === 0 ? [value, pair[1]] : [pair[0], value])
  }
  return (
    <ModalShell
      size="lg"
      titleId={id}
      closeLabel="Close comparison"
      onClose={close}
      contentClassName="max-sm:p-3!"
    >
      <header className="space-y-1 pr-10">
        <h2 id={id} className="text-lg font-bold">
          Compare guild lineups
        </h2>
        <p className="text-sm wrap-anywhere text-secondary-wh40k">
          {fight.title} · {fight.label} · Season {season}
        </p>
      </header>
      <div className="grid min-w-0 gap-(--kit-gap) sm:grid-cols-2">
        {[a, b].map((row, i) => {
          const label = i ? 'B' : 'A'
          return (
            <div key={label} className="grid min-w-0 content-start gap-2">
              <label className="flex min-w-0 items-center gap-2 text-sm font-semibold">
                <span>
                  <span className="sr-only">Lineup </span>
                  {label}
                </span>
                <select
                  value={pair[i]}
                  onChange={(e) => change(i, Number(e.target.value))}
                  className="min-h-11 min-w-0 flex-1 cursor-pointer rounded-lg border border-(--card-border) bg-(--bg-secondary) px-2 text-sm font-medium text-primary-wh40k"
                >
                  {fight.rows.map((option, index) => (
                    <option key={option.id} value={index}>
                      {index + 1} · {resultNumber(option.avgDamage)} avg ·{' '}
                      {resultNumber(option.battleCount)} battles
                    </option>
                  ))}
                </select>
              </label>
              <AtlasLineup
                rec={{ team_composition: row.composition }}
                heroMappings={heroMappings}
                label={'Lineup ' + label + ' units'}
              />
            </div>
          )
        })}
      </div>
      <div aria-live="polite" aria-atomic="true" className="space-y-2 text-sm">
        <p className="font-semibold text-(--accent)">
          {damageDifference(a, b)}
        </p>
        {units ? (
          <dl className="grid min-w-0 grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm wrap-anywhere">
            <dt className="text-secondary-wh40k">Shared</dt>
            <dd>{units.shared.join(', ') || 'None'}</dd>
            {units.onlyA.length || units.onlyB.length ? (
              <>
                <dt className="text-secondary-wh40k">Only A</dt>
                <dd>{units.onlyA.join(', ') || 'None'}</dd>
                <dt className="text-secondary-wh40k">Only B</dt>
                <dd>{units.onlyB.join(', ') || 'None'}</dd>
              </>
            ) : (
              <>
                <dt className="text-secondary-wh40k">Same units</dt>
                <dd>Recorded unit details can differ between lineups.</dd>
              </>
            )}
          </dl>
        ) : (
          <p>Unit details are incomplete for this comparison.</p>
        )}
      </div>
      <table
        aria-label="Guild lineup results"
        className="w-full table-fixed text-right text-xs tabular-nums sm:text-sm"
      >
        <thead>
          <tr>
            <th className="py-1 text-left" scope="col">
              Measure
            </th>
            <th scope="col">A</th>
            <th scope="col">B</th>
          </tr>
        </thead>
        <tbody>
          {measures.map(([key, label, pct]) => (
            <tr key={key} className="border-t border-(--card-border)">
              <th
                className="py-1.5 text-left font-medium text-secondary-wh40k"
                scope="row"
              >
                {label}
              </th>
              <td className="wrap-anywhere">{resultNumber(a[key], pct)}</td>
              <td className="wrap-anywhere">{resultNumber(b[key], pct)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="text-xs leading-relaxed text-secondary-wh40k">
        These results include every stage of this encounter. Different stages
        and finishing blows can affect damage. Lower variation means more
        consistent damage.
      </p>
    </ModalShell>
  )
}

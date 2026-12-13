import { useState } from 'react'
import { ChevronRight, Star } from 'lucide-react'
import { SegmentedToggle } from '@tacticus/ui-kit'
import {
  cellKey,
  attackRow,
  type MatchupGrid
} from '@/app/lib/war/meta-insights/matchup-grid'
import { percent, REPORT_FLOOR, sampleText } from '../snapshot-text'
import { matchupTone, type Pair } from './comparison'

export function MatchupList({
  grid,
  pair,
  inspect
}: {
  grid: MatchupGrid
  pair: Pair
  inspect: (next: Pair) => void
}) {
  const [axis, setAxis] = useState<'defense' | 'attack'>('defense')
  const byDefense = axis === 'defense'
  const title = byDefense
    ? 'Attacks against ' + pair.defense
    : 'Defenses against ' + pair.attack
  const rows = byDefense
    ? grid.attacks.map((row) => ({
        type: row.type,
        overall: row.rate,
        next: { attack: row.type, defense: pair.defense },
        cell: grid.cells.get(cellKey(row.type, pair.defense))
      }))
    : attackRow(grid, pair.attack).map(({ defence, cell }) => ({
        type: defence.type,
        overall: defence.rate,
        next: { attack: pair.attack, defense: defence.type },
        cell
      }))
  return (
    <div className="space-y-2 md:hidden">
      <SegmentedToggle
        label="List matchups"
        className="w-full [&_button]:min-h-11 [&_button]:text-sm"
        value={axis}
        onChange={setAxis}
        options={[
          { value: 'defense', label: 'By defense' },
          { value: 'attack', label: 'By attack' }
        ]}
      />
      <h2 className="text-sm font-semibold wrap-anywhere">{title}</h2>
      <ul
        aria-label={title}
        className="divide-y divide-(--card-border) overflow-hidden rounded-xl border border-(--card-border) bg-(--card-bg)"
      >
        {rows.map(({ type, next, cell, overall }) => {
          const best = grid.bestAttack.get(next.defense) === next.attack
          const selected =
            pair.attack === next.attack && pair.defense === next.defense
          const tone = cell ? matchupTone(cell.rate, grid.average) : 'even'
          return (
            <li key={type}>
              <button
                type="button"
                aria-haspopup="dialog"
                aria-pressed={selected}
                onClick={() => inspect(next)}
                className={
                  'flex min-h-14 w-full items-center gap-2 px-3 py-2 text-left text-sm text-primary-wh40k hover:bg-(--hover-bg) focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-(--primary) ' +
                  (selected
                    ? 'bg-(--hover-bg) inset-ring-2 inset-ring-(--primary)'
                    : '')
                }
              >
                <span className="min-w-0 flex-1 space-y-1">
                  <span className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5">
                    <strong className="inline-flex min-w-0 items-center gap-1 wrap-anywhere">
                      {best && (
                        <>
                          <Star
                            aria-hidden
                            className="size-3.5 shrink-0 fill-current"
                          />
                          <span className="sr-only">Top attack · </span>
                        </>
                      )}
                      {type}
                    </strong>
                    <span className="font-semibold tabular-nums">
                      {cell ? percent(cell.rate) + ' clear' : '—'}
                    </span>
                  </span>
                  {cell ? (
                    <>
                      <span
                        aria-hidden
                        className="relative block h-1.5 rounded-full bg-(--card-border)"
                      >
                        <span
                          className={
                            'block h-full rounded-full ' +
                            (tone === 'above'
                              ? 'bg-(--success)'
                              : tone === 'below'
                                ? 'bg-(--danger)'
                                : 'bg-(--accent)')
                          }
                          style={{ width: 100 * cell.rate + '%' }}
                        />
                        {grid.average !== null && (
                          <span
                            className="absolute inset-y-[-2px] w-0.5 -translate-x-1/2 bg-current"
                            style={{ left: 100 * grid.average + '%' }}
                          />
                        )}
                      </span>
                      <span
                        className={
                          'flex flex-wrap items-center justify-between gap-x-2 text-xs tabular-nums text-secondary-wh40k ' +
                          (cell.lowSample
                            ? 'rounded border border-dashed border-current px-1 py-0.5'
                            : '')
                        }
                      >
                        <span>{sampleText(cell, 'Low sample')}</span>
                        <span>
                          {!byDefense
                            ? percent(overall) + ' hold overall'
                            : (tone === 'even'
                                ? 'Near'
                                : tone === 'above'
                                  ? 'Above'
                                  : 'Below') + ' average'}
                        </span>
                      </span>
                    </>
                  ) : (
                    <span className="block text-xs text-secondary-wh40k">
                      Fewer than {REPORT_FLOOR} battles
                    </span>
                  )}
                </span>
                <ChevronRight aria-hidden className="size-4 shrink-0" />
              </button>
            </li>
          )
        })}
      </ul>
    </div>
  )
}

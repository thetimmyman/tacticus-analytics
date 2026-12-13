import { ClearRing } from './ClearRing'
import { ChevronRight, Star } from 'lucide-react'
import { Panel, SegmentedToggle } from '@tacticus/ui-kit'
import {
  cellKey,
  type MatchupGrid,
  LOW_SAMPLE_BATTLES
} from '@/app/lib/war/meta-insights/matchup-grid'
import { formatCount } from '@/app/lib/war/meta-insights/meta-insights'
import { REPORT_FLOOR, percent } from '../snapshot-text'
import { pointDifference, EVEN_BAND, type Pair, type Size } from './comparison'

interface Props {
  grid: MatchupGrid
  pair: Pair
  select: (next: Pair) => void
  inspect: (next: Pair) => void
  size: Size
  setSize: (size: Size) => void
  available: number
}

const picker =
  'block mt-1 w-full min-h-11 min-w-0 rounded-lg border border-(--card-border) bg-(--input-bg) px-2 text-base font-medium text-primary-wh40k [--select-arrow-space:1.5rem] [background-position:right_4px_center] [background-size:16px_16px] sm:text-sm'

export function GridControls({
  grid,
  pair,
  select,
  inspect,
  size,
  setSize,
  available
}: Props) {
  const cell = grid.cells.get(cellKey(pair.attack, pair.defense))
  const top = grid.bestAttack.get(pair.defense)
  const best = top === pair.attack
  const attack = grid.attacks.find((a) => a.type === pair.attack)
  const defense = grid.defences.find((d) => d.type === pair.defense)
  const long = pair.attack.length > 12 || pair.defense.length > 12
  return (
    <>
      <div className="flex min-w-0 flex-wrap items-center justify-between gap-x-3 gap-y-1">
        {available > 6 && (
          <div className="flex min-w-0 flex-1 basis-64 items-center justify-between gap-2 sm:flex-none sm:basis-auto">
            <span className="text-xs font-medium text-secondary-wh40k sm:text-sm">
              Most used
            </span>
            <SegmentedToggle<Size>
              label="Most-fought team types shown"
              value={size}
              onChange={setSize}
              className="[&_button]:min-h-11 [&_button]:min-w-11 [&_button]:text-sm"
              options={[
                { value: '6', label: '6' },
                { value: '8', label: '8' },
                { value: '12', label: '12' },
                { value: 'all', label: 'All' }
              ]}
            />
          </div>
        )}
        <p
          className="text-xs tabular-nums text-secondary-wh40k sm:text-sm"
          aria-live="polite"
        >
          <strong className="text-primary-wh40k">
            {grid.average === null ? '—' : percent(grid.average)}
          </strong>{' '}
          grid average · {formatCount(grid.battles)} battles
        </p>
      </div>
      <Panel>
        <div className="grid min-w-0 items-end gap-2 lg:grid-cols-[minmax(0,1.45fr)_minmax(17rem,1fr)] lg:gap-5">
          <div
            className={
              'grid items-end gap-2 ' +
              (long ? 'grid-cols-1 min-[420px]:grid-cols-2' : 'grid-cols-2')
            }
          >
            <label className="min-w-0 text-xs font-semibold text-secondary-wh40k sm:text-sm">
              Attacking<span className="sr-only"> team type</span>
              <select
                className={picker}
                aria-label="Attacking team type"
                value={pair.attack}
                onChange={(e) => select({ ...pair, attack: e.target.value })}
              >
                {grid.attacks.map((row) => (
                  <option key={row.type}>{row.type}</option>
                ))}
              </select>
              {attack && (
                <span className="mt-1 block text-xs font-normal tabular-nums">
                  {percent(attack.rate)} clear · {formatCount(attack.battles)}
                  <span className="sr-only"> battles overall</span>
                </span>
              )}
            </label>
            <label className="min-w-0 text-xs font-semibold text-secondary-wh40k sm:text-sm">
              Defending<span className="sr-only"> team type</span>
              <select
                className={picker}
                aria-label="Defending team type"
                value={pair.defense}
                onChange={(e) => select({ ...pair, defense: e.target.value })}
              >
                {grid.defences.map((row) => (
                  <option key={row.type}>{row.type}</option>
                ))}
              </select>
              {defense && (
                <span className="mt-1 block text-xs font-normal tabular-nums">
                  {percent(defense.rate)} hold · {formatCount(defense.battles)}
                  <span className="sr-only"> battles overall</span>
                </span>
              )}
            </label>
          </div>
          <div className="flex min-w-0 items-center justify-between gap-1 lg:self-center">
            <button
              type="button"
              aria-haspopup="dialog"
              onClick={() => inspect(pair)}
              className="flex min-h-11 min-w-0 items-center gap-x-1 rounded-lg py-0.5 text-left hover:underline"
            >
              {cell && (
                <span className="mr-1 hidden size-10 shrink-0 min-[370px]:block sm:mr-2 sm:size-13">
                  <ClearRing rate={cell.rate} average={grid.average} />
                </span>
              )}
              <span className="block min-w-0 text-xs tabular-nums text-secondary-wh40k">
                <span className="sr-only">
                  Matchup details for {pair.attack} against {pair.defense},{' '}
                </span>
                <strong className="block text-base text-primary-wh40k sm:text-lg">
                  {cell ? percent(cell.rate) + ' clear' : 'No rate'}
                </strong>
                {cell
                  ? formatCount(cell.battles) +
                    ' battles' +
                    (cell.lowSample ? ' · Low sample' : '')
                  : 'Under ' + REPORT_FLOOR + ' battles'}
              </span>
              <ChevronRight aria-hidden className="size-4 shrink-0" />
            </button>
            <div className="min-w-0 text-right text-xs text-secondary-wh40k">
              {best && cell && grid.average !== null ? (
                <div className="space-y-1">
                  <span className="inline-flex items-center gap-1 font-semibold text-primary-wh40k">
                    <Star aria-hidden className="size-3.5 fill-current" />
                    Top attack
                  </span>
                  <p>{pointDifference(cell.rate, grid.average)} vs grid</p>
                </div>
              ) : top ? (
                <button
                  type="button"
                  onClick={() => select({ ...pair, attack: top })}
                  className="inline-flex min-h-11 max-w-full flex-col items-end justify-center rounded-lg px-1 enabled:hover:underline"
                >
                  <span className="inline-flex items-center gap-1 font-semibold text-primary-wh40k">
                    <Star
                      aria-hidden
                      className="size-3.5 shrink-0 fill-current"
                    />
                    Select top attack
                  </span>
                  <span className="block max-w-full text-right wrap-anywhere">
                    {top}
                  </span>
                </button>
              ) : (
                <span>No ranked attack</span>
              )}
            </div>
          </div>
        </div>
      </Panel>
    </>
  )
}
export function ReadingGuide() {
  return (
    <details className="rounded-lg border border-(--card-border) bg-(--card-bg) text-sm">
      <summary className="min-h-11 cursor-pointer rounded-lg px-3 py-3 font-medium">
        How to read the grid
      </summary>
      <ul className="list-disc space-y-1.5 px-4 pb-3 pl-7 text-secondary-wh40k">
        <li>
          Rows attack and columns defend. Headers summarize each type across the
          full report. The grid average weights visible pairs by their battle
          counts. The mark on each bar shows that average.
        </li>
        <li>
          Green and red mark rates at least {Math.round(EVEN_BAND * 100)}{' '}
          percentage points above and below the grid average. Changes in
          percentage points are marked “pp”.
        </li>
        <li>
          The star marks the top attack for each visible defense by the lower
          bound of its 95% Wilson interval. This accounts for sample size. A
          higher clear rate can come from fewer battles.
        </li>
        <li>
          The count under a rate is the number of battles (n). Dashed pairs have
          fewer than {LOW_SAMPLE_BATTLES} battles and cannot earn a star. A dash
          means fewer than {REPORT_FLOOR} battles and no rate.
        </li>
        <li>
          Officers import battles from across guilds. Individual lineups, ranks
          and zone bonuses vary. The report refreshes hourly.
        </li>
      </ul>
    </details>
  )
}

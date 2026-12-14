import {
  useEffect,
  useRef,
  type KeyboardEvent,
  type CSSProperties
} from 'react'
import { Star } from 'lucide-react'
import { DataTable, type DataTableColumn } from '@tacticus/ui-kit'
import {
  cellKey,
  type GridAxis,
  type GridCell,
  type MatchupGrid
} from '@/app/lib/war/meta-insights/matchup-grid'
import { formatCount } from '@/app/lib/war/meta-insights/meta-insights'
import { percent, REPORT_FLOOR } from '../snapshot-text'
import { matchupTone, movePair, type Pair } from './comparison'

type Props = {
  grid: MatchupGrid
  pair: Pair
  select: (next: Pair) => void
  inspect: (next: Pair) => void
}

function tint(cell: GridCell | undefined, average: number | null) {
  if (!cell || average === null) return undefined
  const tone = matchupTone(cell.rate, average)
  if (tone === 'even') return 'var(--bg-secondary)'
  const token = tone === 'above' ? '--success' : '--danger'
  const strength = Math.round(
    9 + Math.min(1, Math.abs(cell.rate - average) / 0.25) * 16
  )
  return (
    'color-mix(in srgb, var(' + token + ') ' + strength + '%, var(--card-bg))'
  )
}

function Result({
  cell,
  best,
  average
}: {
  cell?: GridCell
  best: boolean
  average: number | null
}) {
  if (!cell)
    return (
      <>
        <span aria-hidden className="text-sm text-secondary-wh40k">
          —
        </span>
        <span className="sr-only">
          Fewer than {REPORT_FLOOR} battles, no rate reported
        </span>
      </>
    )
  const tone = matchupTone(cell.rate, average)
  return (
    <>
      <span className="inline-flex items-center justify-center gap-1 text-sm font-bold">
        {best && (
          <>
            <Star aria-hidden className="size-3.5 fill-current" />
            <span className="sr-only">Top attack, </span>
          </>
        )}
        {percent(cell.rate)}
        <span className="sr-only">
          {' '}
          clear, {tone === 'even' ? 'near' : tone} average,{' '}
        </span>
      </span>
      <span className="text-xs">
        <span aria-hidden>n </span>
        {formatCount(cell.battles)}
        <span className="sr-only"> battles</span>
      </span>
      {cell.lowSample && (
        <span className="text-xs font-semibold">low sample</span>
      )}
    </>
  )
}

// Keep both pinned headers clear of the selected button. Changing a picker
// should scroll only the matrix, without moving focus away from that picker.
function reveal(button: HTMLButtonElement) {
  const table = button.closest('table')
  const frame = table?.parentElement
  const corner = table?.querySelector('th')
  if (!frame || !corner) return
  const rect = button.getBoundingClientRect()
  const pinned = corner.getBoundingClientRect()
  const view = frame.getBoundingClientRect()
  const offset = (
    start: number,
    end: number,
    leading: number,
    trailing: number
  ) =>
    start < leading
      ? Math.floor(start - leading)
      : end > trailing
        ? Math.ceil(end - trailing)
        : 0
  const left = offset(
    rect.left,
    rect.right,
    pinned.right,
    view.left + frame.clientWidth
  )
  const top = offset(
    rect.top,
    rect.bottom,
    pinned.bottom,
    view.top + frame.clientHeight
  )
  if (left || top) frame.scrollBy({ left, top, behavior: 'instant' })
}

export function RateMatrix({ grid, pair, select, inspect }: Props) {
  const cells = useRef(new Map<string, HTMLButtonElement>())
  const activeKey = cellKey(pair.attack, pair.defense)
  useEffect(() => {
    const button = cells.current.get(activeKey)
    if (button) reveal(button)
  }, [activeKey, grid])
  function move(event: KeyboardEvent<HTMLButtonElement>, current: Pair) {
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return
    const next = movePair(grid, current, event.key)
    if (!next) return
    event.preventDefault()
    select(next)
    cells.current.get(cellKey(next.attack, next.defense))?.focus()
  }
  const columns: DataTableColumn<GridAxis>[] = [
    {
      key: 'attacks',
      header: (
        <span>
          Attack ↓<br />
          Defense →
        </span>
      ),
      rowHeader: true,
      sortable: false,
      className: 'w-[7.5rem] min-w-[7.5rem]',
      render: (row) => (
        <span
          className={
            'flex flex-col gap-0.5 text-xs ' +
            (pair.attack === row.type
              ? 'text-accent-wh40k'
              : 'text-primary-wh40k')
          }
        >
          <strong>{row.type}</strong>
          <span className="font-normal text-secondary-wh40k">
            {percent(row.rate)} clear
          </span>
        </span>
      )
    },
    ...grid.defences.map(
      ({ type: defense, rate }): DataTableColumn<GridAxis> => ({
        key: 'against-' + defense,
        align: 'center',
        sortable: false,
        className: 'min-w-21 p-0! whitespace-normal!',
        header: (
          <span
            className={
              'flex min-w-0 flex-col gap-0.5 wrap-anywhere ' +
              (pair.defense === defense
                ? 'text-accent-wh40k'
                : 'text-primary-wh40k')
            }
          >
            <strong>{defense}</strong>
            <span className="font-normal text-secondary-wh40k">
              {percent(rate)} hold
            </span>
          </span>
        ),
        render: ({ type: attack }) => {
          const key = cellKey(attack, defense)
          const cell = grid.cells.get(key)
          const selected = key === activeKey
          const next = { attack, defense }
          const related = pair.attack === attack || pair.defense === defense
          return (
            <button
              type="button"
              aria-pressed={selected}
              aria-haspopup="dialog"
              tabIndex={selected ? 0 : -1}
              ref={(button) => {
                if (button) cells.current.set(key, button)
                else cells.current.delete(key)
              }}
              onKeyDown={(event) => move(event, next)}
              onFocus={(event) => reveal(event.currentTarget)}
              onClick={() => inspect(next)}
              style={{ backgroundColor: tint(cell, grid.average) }}
              className={
                'no-transition flex min-h-[3.25rem] w-full scroll-my-24 flex-col items-center justify-center gap-0.5 rounded-md px-1 py-1 text-primary-wh40k hover:inset-ring-2 hover:inset-ring-(--primary) hover:filter-none focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-current ' +
                (cell?.lowSample
                  ? 'border border-dashed border-current '
                  : '') +
                (selected
                  ? 'inset-ring-2 inset-ring-(--primary)'
                  : related
                    ? 'inset-ring-1 inset-ring-(--accent)/60'
                    : '')
              }
            >
              <span className="sr-only">
                {attack} against {defense},{' '}
              </span>
              <Result
                cell={cell}
                best={grid.bestAttack.get(defense) === attack}
                average={grid.average}
              />
            </button>
          )
        }
      })
    )
  ]
  return (
    <div
      className="hidden md:block"
      style={
        {
          '--matrix-min': 7.5 + 5.25 * grid.defences.length + 'rem'
        } as CSSProperties
      }
    >
      <DataTable
        aria-label="Clear rates by attack and defense"
        density="compact"
        rows={grid.attacks}
        columns={columns}
        rowKey={(row) => row.type}
        stickyHeader
        stickyFirstColumn
        maxHeight="min(74dvh, 48rem)"
        className="overflow-hidden rounded-xl border border-(--card-border) bg-(--card-bg)"
        tableClassName="min-w-(--matrix-min) table-fixed border-separate border-spacing-0 [&_td]:p-0.5! [&_th]:whitespace-normal! [&_thead_th>span]:px-1! [&_thead_th>span]:min-h-14 [&_tbody_th]:w-[7.5rem]"
      />
    </div>
  )
}

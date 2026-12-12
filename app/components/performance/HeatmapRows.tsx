'use client'

import { useEffect, useState, useRef } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { BossPortrait } from '@/app/components/ui/BossPortrait'
import { ChevronDown } from 'lucide-react'
import { DataTable, type DataTableColumn } from '@tacticus/ui-kit'
import { HeatCell, type Inspection } from './TargetInspection'
import type { HeatBoss, HeatRow, HeatSort } from './target-heatmap'

interface Props {
  rows: HeatRow[]
  bosses: HeatBoss[]
  selected: HeatBoss
  sort: HeatSort
  sortBy: (sort: HeatSort) => void
  expanded: Set<string>
  toggle: (id: string) => void
  inspect: (selection: Inspection) => void
  loss: boolean
  compare: boolean
}

function player(row: HeatRow, { expanded, toggle }: Props) {
  if (row.loop !== null)
    return (
      <span className="pl-4 text-xs text-secondary-wh40k">
        Loop {row.loop + 1}
      </span>
    )
  if (!row.breakdown.length)
    return (
      <span className="font-semibold text-primary-wh40k wrap-anywhere">
        {row.name}
      </span>
    )
  return (
    <button
      type="button"
      onClick={() => toggle(row.id)}
      aria-label={row.name + ' loop results'}
      aria-expanded={expanded.has(row.id)}
      className="group flex min-h-11 w-full min-w-0 items-center gap-1 rounded-lg text-left text-sm font-semibold text-primary-wh40k hover:underline focus-visible:-outline-offset-2"
    >
      <ChevronDown
        aria-hidden
        className="size-4 shrink-0 -rotate-90 text-secondary-wh40k group-aria-expanded:rotate-0 motion-safe:transition-transform"
      />
      <span className="min-w-0 wrap-anywhere">{row.name}</span>
    </button>
  )
}

function change(row: HeatRow) {
  return row.change == null
    ? '—'
    : row.change > 0
      ? '+' + row.change
      : String(row.change)
}
function score(row: HeatRow) {
  return (
    <strong className="text-sm text-primary-wh40k">
      {row.score == null ? '—' : row.score.toFixed(2)}
    </strong>
  )
}

const pageButton =
  'inline-flex min-h-11 items-center gap-1 rounded-lg px-2 text-sm font-medium text-primary-wh40k hover:bg-(--hover-bg) disabled:opacity-50'
export function WideHeatmap(props: Props) {
  const { rows, bosses, sort, sortBy, expanded, loss, inspect, compare } = props
  const wrapper = useRef<HTMLDivElement>(null)
  const [perPage, setPerPage] = useState(3)
  const [first, setFirst] = useState({ focus: props.selected.key, index: 0 })
  // Allow 19rem for player and score, then fit complete encounter columns
  // to the measured panel width.
  useEffect(() => {
    const panel = wrapper.current
    if (!panel || typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(() => {
      const unit =
        parseFloat(getComputedStyle(document.documentElement).fontSize) || 16
      setPerPage(Math.max(1, Math.floor((panel.clientWidth / unit - 19) / 7.5)))
    })
    observer.observe(panel)
    return () => observer.disconnect()
  }, [])
  const selected = bosses.indexOf(props.selected)
  const chosen =
    first.focus === props.selected.key && first.index < bosses.length
      ? first.index
      : selected
  const offset = Math.floor(Math.max(chosen, 0) / perPage) * perPage
  const move = (index: number) => setFirst({ focus: props.selected.key, index })
  const columns: DataTableColumn<HeatRow>[] = [
    {
      key: 'name',
      header: 'Player',
      className: 'w-52',
      render: (row) => (
        <div>
          {player(row, props)}
          <p className="flex flex-wrap gap-x-2 text-xs text-secondary-wh40k">
            <span>
              {row.tokens} {row.tokens === 1 ? 'token' : 'tokens'}
            </span>
            <span>{row.encounters} fought</span>
            {compare && row.loop == null && <span>Rank Δ {change(row)}</span>}
          </p>
        </div>
      )
    },
    {
      key: 'score',
      header: 'Overall',
      align: 'center',
      className: 'w-20',
      render: score
    }
  ]
  for (const boss of bosses.slice(offset, offset + perPage)) {
    columns.push({
      key: 'boss:' + boss.key,
      align: 'center',

      header: (
        <span className="flex min-w-20 max-w-28 flex-col items-center gap-1 py-1 leading-tight">
          {boss.portrait && (
            <span aria-hidden>
              <BossPortrait
                showLoadingState={false}
                showFallback={false}
                bossName={boss.portrait}
                size="small"
                variant="thumbnail"
              />
            </span>
          )}
          <span className="wrap-anywhere">{boss.label}</span>
        </span>
      ),
      sortLabel: boss.label + (loss ? ' token loss' : ' score'),
      render: (row) => (
        <HeatCell row={row} boss={boss} loss={loss} inspect={inspect} />
      )
    })
  }
  const flattened = rows.flatMap((row) =>
    expanded.has(row.id) ? [row, ...row.breakdown] : [row]
  )
  return (
    <div ref={wrapper}>
      {bosses.length > perPage && (
        <nav
          aria-label="Heatmap encounters"
          className="flex items-center justify-between gap-2 border-t border-(--card-border) px-(--kit-pad)"
        >
          <span
            role="status"
            className="text-sm text-secondary-wh40k tabular-nums"
          >
            {offset + 1 === bosses.length
              ? 'Encounter ' + bosses.length
              : 'Encounters ' +
                (offset + 1) +
                '–' +
                Math.min(offset + perPage, bosses.length)}{' '}
            of {bosses.length}
          </span>
          <div className="flex gap-2">
            <button
              type="button"
              className={pageButton}
              disabled={!offset}
              onClick={() => move(offset - perPage)}
            >
              <ChevronLeft size={16} aria-hidden /> Previous encounters
            </button>
            <button
              type="button"
              className={pageButton}
              disabled={offset + perPage >= bosses.length}
              onClick={() => move(offset + perPage)}
            >
              Next encounters <ChevronRight size={16} aria-hidden />
            </button>
          </div>
        </nav>
      )}
      <DataTable<HeatRow>
        tableClassName="table-fixed"
        rows={flattened}
        columns={columns}
        rowClassName={(row) => (row.loop === null ? '' : 'bg-(--hover-bg)')}
        rowKey={(row) => JSON.stringify([row.id, row.loop])}
        externallySorted
        sort={sort}
        onSortChange={sortBy}
        stickyHeader
        maxHeight="min(68dvh, 47rem)"
        density="compact"
      />
    </div>
  )
}

export function CompactHeatmap(props: Props) {
  const { rows, selected, expanded, loss, inspect, compare } = props
  const line = (row: HeatRow) => (
    <div
      key={row.loop}
      className="grid min-w-0 grid-cols-[minmax(0,1fr)_5rem] items-center gap-2 py-1"
    >
      <div className="min-w-0">
        {player(row, props)}
        <p className="flex flex-wrap items-baseline gap-x-2 text-xs text-secondary-wh40k">
          {score(row)}{' '}
          <span>
            {row.tokens} {row.tokens === 1 ? 'token' : 'tokens'}
          </span>
          <span>{row.encounters} fought</span>
          {compare && row.loop == null && <span>Rank Δ {change(row)}</span>}
        </p>
      </div>
      <HeatCell row={row} boss={selected} loss={loss} inspect={inspect} />
    </div>
  )
  return (
    <>
      <div className="flex items-center justify-between gap-3 border-y border-(--card-border) bg-(--dropdown-bg-solid) px-(--kit-pad) py-2 text-xs font-semibold text-secondary-wh40k">
        <span className="shrink-0">Player · Overall</span>
        <span className="flex min-w-0 items-center gap-1.5 text-right wrap-anywhere">
          {selected.portrait && (
            <span aria-hidden className="shrink-0">
              <BossPortrait
                showLoadingState={false}
                showFallback={false}
                bossName={selected.portrait}
                size="small"
                variant="thumbnail"
              />
            </span>
          )}
          {selected.label} · {loss ? 'Loss' : 'Score'}
        </span>
      </div>
      <ul className="divide-y divide-(--card-border) px-(--kit-pad) pb-2 tabular-nums">
        {rows.map((row) => (
          <li key={row.id} className="pb-1">
            {line(row)}
            {expanded.has(row.id) && (
              <div className="divide-y divide-(--card-border) border-l-2 border-(--accent) pl-2">
                {row.breakdown.map(line)}
              </div>
            )}
          </li>
        ))}
      </ul>
    </>
  )
}

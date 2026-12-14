'use client'

import { useState, useId } from 'react'
import {
  ChartLine,
  ListOrdered,
  ChevronLeft,
  ChevronRight,
  Table2,
  Users
} from 'lucide-react'
import {
  Button,
  DataTable,
  EmptyState,
  Panel,
  SegmentedToggle,
  type DataTableColumn
} from '@tacticus/ui-kit'
import { LapChart } from './LapChart'
import { ReportRankings } from './BossRankingsPanel'
import { byPlayer, type LapMetric, type ScoredLap } from './report-laps'

const number = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 })
const signed = new Intl.NumberFormat('en-US', {
  maximumFractionDigits: 2,
  signDisplay: 'exceptZero'
})
const pct = new Intl.NumberFormat('en-US', {
  style: 'percent',
  maximumFractionDigits: 1,
  signDisplay: 'exceptZero'
})

function LapTable({
  laps,
  active,
  select
}: {
  laps: ScoredLap[]
  active: ScoredLap
  select: (lap: ScoredLap) => void
}) {
  const pick = (row: ScoredLap) => (
    <button
      type="button"
      aria-pressed={active.loop === row.loop}
      onClick={() => select(row)}
      className="min-h-11 rounded-lg border border-transparent px-2.5 font-semibold text-primary-wh40k hover:bg-(--hover-bg) aria-pressed:border-[color-mix(in_srgb,var(--accent)_45%,var(--card-border))] aria-pressed:bg-(--workspace-current-bg) aria-pressed:font-bold aria-pressed:shadow-[inset_0_-2px_0_var(--accent)]"
    >
      Lap {row.label}
    </button>
  )
  const columns: DataTableColumn<ScoredLap>[] = [
    {
      key: 'lap',
      header: 'Lap',
      rowHeader: true,
      render: pick,
      sortValue: (row) => row.label
    },
    {
      key: 'average',
      header: 'Avg. hit',
      render: (row) => number.format(row.avgDamage),
      sortValue: (row) => row.avgDamage,
      align: 'right'
    },
    {
      key: 'change',
      header: 'Avg. change',
      render: (row) =>
        row.change == null
          ? '—'
          : signed.format(row.change) + ' vs lap ' + row.previous,
      sortable: false,
      align: 'right'
    },
    {
      key: 'total',
      header: 'Total damage',
      render: (row) => number.format(row.totalDamage),
      sortValue: (row) => row.totalDamage,
      align: 'right'
    },
    {
      key: 'hits',
      header: 'Scored hits',
      render: (row) => row.hitCount,
      sortValue: (row) => row.hitCount,
      align: 'right'
    },
    {
      key: 'tokens',
      header: 'Tokens',
      render: (row) => row.tokenCount,
      sortValue: (row) => row.tokenCount,
      align: 'right'
    }
  ]
  return (
    <DataTable
      aria-label="Main boss results by lap"
      rows={laps}
      columns={columns}
      rowKey={(row) => String(row.loop)}
      density="compact"
      mobileCard={(row) => (
        <>
          <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
            {pick(row)}
            <div className="text-right tabular-nums">
              <strong>{number.format(row.avgDamage)}</strong> avg. hit
              {row.change != null && (
                <span className="block text-xs text-secondary-wh40k">
                  {signed.format(row.change)} vs lap {row.previous}
                </span>
              )}
            </div>
          </div>
          <p className="mt-1 text-xs tabular-nums text-secondary-wh40k">
            {number.format(row.totalDamage)} damage · {row.hitCount} scored ·{' '}
            {row.tokenCount} tokens
          </p>
        </>
      )}
    />
  )
}

export function BossLapTrendCard({
  laps,
  battles
}: {
  laps: ScoredLap[]
  battles: (lap: number) => void
}) {
  const playersId = useId()
  const [loop, setLoop] = useState<number>()
  const [metric, setMetric] = useState<LapMetric>('avgDamage')
  const [table, setTable] = useState(false)
  const [expanded, setExpanded] = useState(false)
  const active = laps.find((lap) => lap.loop === loop) ?? laps.at(-1)
  if (!active)
    return (
      <Panel flush as="div">
        <EmptyState title="No scored main laps" size="sm">
          The main chart needs a positive hit after partial finishes are
          excluded.
        </EmptyState>
      </Panel>
    )
  const index = laps.indexOf(active)
  const earlier = laps[index - 1],
    later = laps[index + 1]
  const difference = earlier ? active[metric] - earlier[metric] : null
  const total = byPlayer(active.rows)
  const gaps = laps.some(
    (item) => item.previous != null && item.label > item.previous + 1
  )
  const select = (row: ScoredLap) => setLoop(row.loop)
  const quantity = metric === 'avgDamage' ? 'Average damage' : 'Main tokens'
  const canChart = (laps.at(-1)?.label ?? 0) - (laps[0]?.label ?? 0) <= 250
  return (
    <>
      <Panel
        title="Main boss laps"
        className="max-sm:[&>div:first-child]:justify-between max-sm:[&>div:first-child>.basis-full]:basis-auto"
        headingLevel={3}
        meta={
          laps.length === 1 ? 'One scored lap' : laps.length + ' scored laps'
        }
        actions={
          laps.length > 1 &&
          canChart && (
            <Button
              type="button"
              className="min-h-11 gap-2 text-sm max-sm:capitalize"
              variant="outline"
              onClick={() => setTable(!table)}
            >
              {table ? (
                <ChartLine className="size-4" aria-hidden />
              ) : (
                <Table2 className="size-4" aria-hidden />
              )}
              <span>
                <span className="max-sm:sr-only">Show lap </span>
                {table ? 'chart' : 'table'}
              </span>
            </Button>
          )
        }
      >
        {table || !canChart ? (
          <LapTable laps={laps} active={active} select={select} />
        ) : (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div role="status" className="min-w-0">
                <p className="text-xs font-medium text-secondary-wh40k">
                  Lap {active.label} · {quantity}
                </p>
                <div className="flex flex-wrap items-baseline gap-x-2 text-sm tabular-nums">
                  <strong className="text-2xl leading-tight tracking-tight text-primary-wh40k">
                    {number.format(active[metric])}
                  </strong>
                  {earlier && difference != null ? (
                    <span className="text-secondary-wh40k">
                      <span className="font-semibold text-primary-wh40k">
                        {signed.format(difference)} (
                        {pct.format(difference / earlier[metric])})
                      </span>{' '}
                      vs lap {earlier.label}
                    </span>
                  ) : (
                    <span className="text-secondary-wh40k">
                      First scored lap
                    </span>
                  )}
                </div>
              </div>
              <SegmentedToggle
                label="Lap measure"
                value={metric}
                onChange={setMetric}
                className="max-sm:w-full [&_button]:min-h-11"
                options={[
                  { value: 'avgDamage', label: 'Avg. hit' },
                  { value: 'tokenCount', label: 'Tokens' }
                ]}
              />
            </div>
            {laps.length > 1 && (
              <LapChart
                laps={laps}
                active={active}
                metric={metric}
                select={select}
              />
            )}
            {gaps && (
              <p className="mb-2 text-xs text-secondary-wh40k">
                A dashed line skips laps without a scored main hit.
              </p>
            )}
          </>
        )}
        <div className="mt-2 flex flex-wrap items-center gap-2 border-t border-(--card-border) pt-2">
          {laps.length > 1 && (
            <div className="flex min-w-0 items-center gap-1.5 max-sm:w-full">
              <Button
                type="button"
                variant="outline"
                aria-label="Previous scored lap"
                className="size-11 min-h-11 shrink-0 p-0!"
                disabled={!earlier}
                onClick={() => earlier && select(earlier)}
              >
                <ChevronLeft aria-hidden className="size-4" />
              </Button>
              <select
                aria-label="Selected lap"
                value={active.loop}
                onChange={(e) => setLoop(Number(e.target.value))}
                className="min-h-11 min-w-0 grow rounded-lg border border-(--card-border) bg-(--dropdown-bg-solid) pl-3 text-base font-semibold text-primary-wh40k sm:text-sm"
              >
                {laps.map((row) => (
                  <option key={row.loop} value={row.loop}>
                    Lap {row.label}
                  </option>
                ))}
              </select>
              <Button
                type="button"
                variant="outline"
                aria-label="Next scored lap"
                className="size-11 min-h-11 shrink-0 p-0!"
                disabled={!later}
                onClick={() => later && select(later)}
              >
                <ChevronRight aria-hidden className="size-4" />
              </Button>
            </div>
          )}
          <span className="grow text-xs tabular-nums text-secondary-wh40k sm:text-sm">
            Lap {active.label} · {active.hitCount} scored{' '}
            {active.hitCount === 1 ? 'hit' : 'hits'} · {active.tokenCount}{' '}
            {active.tokenCount === 1 ? 'token' : 'tokens'}
          </span>
          <div className="flex min-w-0 flex-wrap items-center gap-2 max-sm:w-full">
            <Button
              type="button"
              variant="outline"
              onClick={() => battles(active.label)}
              className="min-h-11 grow gap-2 px-2 text-sm"
            >
              <ListOrdered aria-hidden className="size-4 max-[365px]:hidden" />
              Lap {active.label} battles
            </Button>
            <Button
              type="button"
              variant="outline"
              aria-controls={playersId}
              aria-expanded={expanded}
              onClick={() => setExpanded(!expanded)}
              className="min-h-11 grow gap-2 px-2 text-sm"
            >
              <Users aria-hidden className="size-4 max-[365px]:hidden" />
              {expanded
                ? 'Hide players'
                : 'View ' +
                  total.length +
                  (total.length === 1 ? ' player' : ' players')}
            </Button>
          </div>
        </div>
      </Panel>
      <div hidden={!expanded} id={playersId}>
        {expanded && (
          <ReportRankings
            kind="lap"
            title={'Players on lap ' + active.label}
            players={total}
          />
        )}
      </div>
    </>
  )
}

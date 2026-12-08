'use client'

import { useMemo, useState } from 'react'
import { RefreshCw, Star, TableProperties } from 'lucide-react'
import {
  Button,
  Chip,
  EmptyState,
  PageHeader,
  Panel,
  SegmentedToggle,
  Skeleton,
  Stat
} from '@tacticus/ui-kit'
import { InlineAlert, MetricBar } from '@/app/components/ui'
import {
  LOW_SAMPLE_BATTLES,
  attackRow,
  cellKey,
  matchupGrid,
  type GridCell,
  type MatchupGrid
} from '@/app/lib/war/meta-insights/matchup-grid'
import {
  formatCount,
  type MetaInsightsSnapshot
} from '@/app/lib/war/meta-insights/meta-insights'
import { useMetaInsights } from '../use-meta-insights'

type Size = '6' | '8' | '12'

/** Rates within this many points of the grid average read as even. */
const EVEN_BAND = 0.05
/** The snapshot leaves out any pair fought fewer times than this. */
const REPORT_FLOOR = 60

const pct = (rate: number) => `${Math.round(rate * 100)}%`

type Lean = 'above' | 'below' | 'even'

function lean(rate: number, average: number | null): Lean {
  if (average === null || Math.abs(rate - average) < EVEN_BAND) return 'even'
  return rate > average ? 'above' : 'below'
}

/** Tint toward green above the grid average and red below; the number is always printed. */
function tint(rate: number, average: number | null): string | undefined {
  if (average === null) return undefined
  const diff = rate - average
  if (Math.abs(diff) < EVEN_BAND) return undefined
  const strength = Math.round(Math.min(1, Math.abs(diff) / 0.25) * 32)
  const token = diff > 0 ? '--success' : '--danger'
  return `color-mix(in srgb, var(${token}) ${strength}%, transparent)`
}

const LEAN_WORD: Record<Lean, string> = {
  above: 'above average',
  below: 'below average',
  even: 'near average'
}

const DIRECTION = { above: 'up', below: 'down', even: 'flat' } as const
const LEAN_TONE = { above: 'good', below: 'bad', even: 'neutral' } as const

function describe(cell: GridCell, average: number | null): string {
  return `${cell.attack} into ${cell.defence}: ${pct(cell.rate)} cleared in ${formatCount(cell.battles)} battles, ${LEAN_WORD[lean(cell.rate, average)]}${cell.lowSample ? ', low sample' : ''}`
}

function updatedOn(iso: string): string {
  return iso.slice(0, 10)
}

function GridCellView({
  cell,
  average,
  best
}: {
  cell: GridCell | null
  average: number | null
  best: boolean
}) {
  if (!cell) {
    return (
      <td className="border border-(--card-border) px-1 py-1.5 text-center align-middle">
        <span className="text-secondary-wh40k" aria-hidden="true">
          –
        </span>
        <span className="sr-only">
          Fewer than {REPORT_FLOOR} battles, not reported
        </span>
      </td>
    )
  }
  return (
    <td
      className={
        'px-1 py-1.5 text-center align-middle ' +
        (cell.lowSample
          ? 'border border-dashed border-(--warning)'
          : 'border border-(--card-border)')
      }
      style={{ backgroundColor: tint(cell.rate, average) }}
    >
      <span className="sr-only">{describe(cell, average)}</span>
      <span aria-hidden="true" className="block leading-tight">
        <span className="inline-flex items-center gap-0.5 text-sm font-semibold tabular-nums text-primary-wh40k">
          {best && <Star className="h-3 w-3 fill-current" />}
          {pct(cell.rate)}
        </span>
        <span className="block text-micro tabular-nums text-secondary-wh40k">
          n {formatCount(cell.battles)}
        </span>
        {cell.lowSample && (
          <span className="block text-micro font-semibold text-(--warning-text)">
            low sample
          </span>
        )}
      </span>
    </td>
  )
}

function GridTable({ grid }: { grid: MatchupGrid }) {
  return (
    <div className="hidden overflow-x-auto md:block">
      <table className="w-full min-w-max border-collapse text-xs">
        <caption className="sr-only">
          Attack team type clear rate into each defence team type
        </caption>
        <thead>
          <tr>
            <th
              scope="col"
              className="sticky left-0 z-10 bg-(--card-bg) px-2 py-1.5 text-left align-bottom text-micro font-semibold uppercase tracking-wide text-secondary-wh40k"
            >
              Attack ↓ / Defence →
            </th>
            {grid.defences.map((d) => (
              <th
                key={d.type}
                scope="col"
                className="min-w-16 px-1 py-1.5 text-center align-bottom font-semibold text-primary-wh40k"
              >
                <span className="block break-words leading-tight">
                  {d.type}
                </span>
                <span className="block text-micro font-normal tabular-nums text-secondary-wh40k">
                  holds {pct(d.rate)}
                </span>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {grid.attacks.map((a) => (
            <tr key={a.type}>
              <th
                scope="row"
                className="sticky left-0 z-10 bg-(--card-bg) px-2 py-1.5 text-left font-semibold text-primary-wh40k"
              >
                <span className="block leading-tight">{a.type}</span>
                <span className="block text-micro font-normal tabular-nums text-secondary-wh40k">
                  clears {pct(a.rate)}
                </span>
              </th>
              {grid.defences.map((d) => (
                <GridCellView
                  key={d.type}
                  cell={grid.cells.get(cellKey(a.type, d.type)) ?? null}
                  average={grid.average}
                  best={grid.bestAttack.get(d.type) === a.type}
                />
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function AttackerList({
  grid,
  attack,
  onAttack
}: {
  grid: MatchupGrid
  attack: string
  onAttack: (attack: string) => void
}) {
  const rows = attackRow(grid, attack)
  return (
    <div className="md:hidden">
      <div className="px-(--kit-pad) py-2">
        <label
          htmlFor="matchup-attacker"
          className="block text-micro font-semibold uppercase tracking-wide text-secondary-wh40k"
        >
          Attacking team type
        </label>
        <select
          id="matchup-attacker"
          value={attack}
          onChange={(event) => onAttack(event.target.value)}
          className="mt-1 min-h-11 w-full appearance-none rounded-md border border-(--card-border) bg-(--bg-secondary) px-2 text-sm text-primary-wh40k focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-(--primary)"
        >
          {grid.attacks.map((a) => (
            <option key={a.type} value={a.type}>
              {a.type} · clears {pct(a.rate)} in {formatCount(a.battles)}
            </option>
          ))}
        </select>
      </div>
      <ul className="divide-y divide-(--card-border) border-t border-(--card-border)">
        {rows.map(({ defence, cell }) => (
          <li key={defence.type}>
            {cell ? (
              <MetricBar
                label={`Into ${defence.type}`}
                meta={
                  <span className="inline-flex flex-wrap items-center gap-1">
                    <span>defence holds {pct(defence.rate)} overall</span>
                    {cell.lowSample && <Chip tone="warn">Low sample</Chip>}
                    {grid.bestAttack.get(defence.type) === attack && (
                      <Chip tone="good" icon={<Star className="h-3 w-3" />}>
                        Best attack
                      </Chip>
                    )}
                  </span>
                }
                value={cell.rate * 100}
                tone={
                  cell.lowSample
                    ? 'info'
                    : lean(cell.rate, grid.average) === 'above'
                      ? 'success'
                      : lean(cell.rate, grid.average) === 'below'
                        ? 'danger'
                        : 'accent'
                }
                stats={[
                  {
                    key: 'rate',
                    label: 'Cleared',
                    value: pct(cell.rate),
                    delta: {
                      value: LEAN_WORD[lean(cell.rate, grid.average)],
                      direction: DIRECTION[lean(cell.rate, grid.average)],
                      tone: LEAN_TONE[lean(cell.rate, grid.average)]
                    }
                  },
                  {
                    key: 'n',
                    label: 'Battles',
                    value: formatCount(cell.battles)
                  }
                ]}
              />
            ) : (
              <div className="px-(--kit-pad) py-(--kit-row-y)">
                <div className="text-xs font-semibold text-primary-wh40k">
                  Into {defence.type}
                </div>
                <div className="text-micro text-secondary-wh40k">
                  Fewer than {REPORT_FLOOR} battles, so no rate is reported.
                </div>
              </div>
            )}
          </li>
        ))}
      </ul>
    </div>
  )
}

function Legend() {
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1 text-micro text-secondary-wh40k sm:text-xs">
      <li>
        Tint: green is {pct(EVEN_BAND)}+ above the grid average, red is{' '}
        {pct(EVEN_BAND)}+ below. The percentage is always shown.
      </li>
      <li>
        <span className="font-semibold text-(--warning-text)">Low sample</span>:
        under {LOW_SAMPLE_BATTLES} battles, dashed outline, not ranked.
      </li>
      <li>
        <Star className="inline h-3 w-3 fill-current" aria-hidden="true" /> best
        attack into that defence, by confidence in the rate.
      </li>
      <li>– fewer than {REPORT_FLOOR} battles, not reported.</li>
    </ul>
  )
}

function Loading() {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-label="Loading matchup data"
      className="space-y-2"
    >
      <Skeleton className="h-16 w-full rounded-lg" />
      <Skeleton className="h-64 w-full rounded-lg" />
      <span className="sr-only">Loading matchup data…</span>
    </div>
  )
}

export default function MatchupGridClient() {
  const insights = useMetaInsights()
  const snapshot: MetaInsightsSnapshot | null = insights.data ?? null
  const [size, setSize] = useState<Size>('8')
  const [picked, setPicked] = useState<string | null>(null)

  const grid = useMemo(
    () => (snapshot ? matchupGrid(snapshot, { size: Number(size) }) : null),
    [snapshot, size]
  )
  const attack =
    grid && grid.attacks.some((a) => a.type === picked)
      ? picked
      : (grid?.attacks[0]?.type ?? null)

  const reload = (
    <Button
      variant="outline"
      size="sm"
      disabled={insights.isFetching}
      onClick={() => insights.refetch()}
      className="min-h-11 sm:min-h-8"
    >
      <RefreshCw
        className={`mr-2 h-3 w-3 ${insights.isFetching ? 'animate-spin' : ''}`}
        aria-hidden="true"
      />
      Reload
    </Button>
  )

  const header = (
    <PageHeader
      kicker="War Room"
      title="Matchup Grid"
      description="How often each attack team type clears each defence team type. Counts cover every guild war battle recorded here from officer imports, across all guilds."
      meta={
        snapshot ? (
          <>
            <Chip>
              Seasons {snapshot.seasons[0] ?? '?'}
              {snapshot.seasons.length > 1
                ? `–${snapshot.seasons[snapshot.seasons.length - 1]}`
                : ''}
            </Chip>
            <Chip>Updated {updatedOn(snapshot.generatedAt)}</Chip>
          </>
        ) : null
      }
      actions={reload}
    />
  )

  let body
  if (insights.isPending) {
    body = <Loading />
  } else if (insights.isError) {
    body = (
      <InlineAlert
        tone="danger"
        role="alert"
        title="Matchup data could not be loaded"
      >
        This is a loading problem, not an empty result. Use Reload to try again.
      </InlineAlert>
    )
  } else if (!grid || !attack || grid.cells.size === 0) {
    body = (
      <EmptyState icon={TableProperties} title="No matchup data yet">
        Matchups are counted from guild war battles that officers import. None
        have been counted yet, so there is nothing to show. The counts refresh
        hourly once war data has been imported.
      </EmptyState>
    )
  } else {
    body = (
      <>
        <Panel
          title="Overview"
          meta={`${formatCount(grid.battles)} battles. Choose how many of the most-fought team types to show.`}
          actions={
            <SegmentedToggle<Size>
              label="Most-fought team types shown"
              className="w-full sm:w-auto"
              value={size}
              onChange={setSize}
              options={[
                { value: '6', label: '6' },
                { value: '8', label: '8' },
                { value: '12', label: '12' }
              ]}
            />
          }
        >
          <div className="flex flex-wrap gap-x-6 gap-y-2">
            <Stat
              label="Battles in grid"
              value={formatCount(grid.battles)}
              size="sm"
            />
            <Stat
              label="Average clear rate"
              value={grid.average === null ? 'n/a' : pct(grid.average)}
              size="sm"
            />
            <Stat
              label="Team types"
              value={`${grid.attacks.length} attack, ${grid.defences.length} defence`}
              size="sm"
            />
          </div>
        </Panel>
        <Panel
          title="Clear rate by matchup"
          meta="Rows attack, columns defend. Most-fought team types first."
          flush
          footer={<Legend />}
        >
          <GridTable grid={grid} />
          <AttackerList grid={grid} attack={attack} onAttack={setPicked} />
        </Panel>
      </>
    )
  }

  return (
    <div className="mx-auto max-w-7xl space-y-(--kit-gap)">
      {header}
      {body}
    </div>
  )
}

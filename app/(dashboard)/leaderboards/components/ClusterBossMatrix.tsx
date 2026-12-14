'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import {
  DataTable,
  Panel,
  SegmentedToggle,
  type DataTableColumn
} from '@tacticus/ui-kit'
import { ArrowLeft, ArrowRight, LayoutGrid } from 'lucide-react'
import { BossPortrait } from '@/app/components/ui/BossPortrait'
import { BarMeter } from '@/app/components/ui/BarMeter'
import { lapNumbering } from '@/app/components/dashboard-summary/lap-numbering'
import { dbClient } from '@/app/lib/db/client'
import { useMediaQuery } from '@/app/lib/hooks/useMediaQuery'
import { formatGuildDisplayLabel } from '@/app/lib/format/guild'
import {
  getClusterBossMatrixRPC,
  buildClusterBossMatrices,
  type ClusterBossMatrixRow,
  type BossColumn,
  type ClusterBossMatrices
} from '@/app/lib/data/cluster-boss-matrix'
import {
  bossStandings,
  type BossMetric,
  type BossStanding
} from './boss-standings'

interface Props {
  season: string
  clusterCode: string
  labels?: Record<string, string>
}
const numbers = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 })
const button =
  'inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center gap-1.5 rounded-lg border border-(--card-border) px-2 text-xs font-semibold text-primary-wh40k hover:bg-(--hover-bg) disabled:cursor-default disabled:opacity-50'
const input =
  'mt-1 block min-h-11 w-full min-w-0 rounded-lg border border-(--card-border) bg-(--bg-secondary) px-2 text-sm font-medium text-primary-wh40k [--select-arrow-space:1.5rem] [background-size:16px_16px] [background-position:right_4px_center]'
const metrics = [
  { value: 'damage' as const, label: 'Damage per token' },
  { value: 'tokens' as const, label: 'Tokens to kill' }
]

export default function ClusterBossMatrix({
  season,
  clusterCode,
  labels
}: Props) {
  const [attempt, setAttempt] = useState(0)
  const [rows, setRows] = useState<ClusterBossMatrixRow[] | null>(null)
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    let active = true
    void getClusterBossMatrixRPC(dbClient(), { clusterCode, season })
      .then((result) => {
        if (active) setRows(result)
      })
      .catch(() => {
        if (active) setFailed(true)
      })
    return () => {
      active = false
    }
  }, [clusterCode, season, attempt])
  if (failed)
    return (
      <div
        role="alert"
        className="flex flex-wrap items-center justify-between gap-2 text-sm text-primary-wh40k"
      >
        Couldn’t load boss comparisons.
        <button
          className={button}
          type="button"
          onClick={() => {
            setFailed(false)
            setAttempt((n) => n + 1)
          }}
        >
          Retry bosses
        </button>
      </div>
    )
  if (!rows)
    return (
      <p className="py-4 text-sm text-secondary-wh40k" role="status">
        Loading boss comparisons…
      </p>
    )
  if (!rows.length)
    return (
      <p className="py-4 text-sm text-secondary-wh40k">
        No Legendary or Mythic stages recorded for season {season}.
      </p>
    )
  return <Comparison rows={rows} labels={labels} />
}
function Comparison({
  rows,
  labels
}: {
  rows: ClusterBossMatrixRow[]
  labels?: Record<string, string>
}) {
  const [metric, setMetric] = useState<BossMetric>('damage')
  const [loopIndex, setLoopIndex] = useState<number | null>(null)
  const [stageKey, setStageKey] = useState<string | null>(null)
  const [includeFinishers, setFinishers] = useState(false)
  const [includeSideBosses, setSides] = useState(true)
  const wide = useMediaQuery('(min-width: 1024px)')
  const stageSelect = useRef<HTMLSelectElement>(null)
  const matrices = useMemo(
    () =>
      buildClusterBossMatrices(rows, {
        loopIndex,
        includeFinishers,
        includeSideBosses
      }),
    [rows, loopIndex, includeFinishers, includeSideBosses]
  )
  const { columns, loops, selectedLoop } = matrices
  const lap = lapNumbering(loops)
  const stage =
    stageKey === 'all' || (wide && stageKey === null)
      ? undefined
      : (columns.find((c) => c.key === stageKey) ?? columns[0])
  const byDamage = metric === 'damage'
  const title = byDamage ? 'Damage per token' : 'Tokens to kill'
  const name = (code: string) =>
    labels?.[code] ?? formatGuildDisplayLabel(null, code)
  const index = stage ? columns.indexOf(stage) : -1
  const selectStage = (key: string) => {
    setStageKey(key)
    stageSelect.current?.focus({ preventScroll: true })
    stageSelect.current?.scrollIntoView?.({ block: 'nearest' })
  }
  return (
    <div className="min-w-0 space-y-(--kit-gap)">
      <Panel>
        <div className="flex flex-wrap items-end gap-x-4 gap-y-2">
          <div className="grid w-full min-w-0 grid-cols-[5.25rem_minmax(0,1fr)] gap-2 text-xs font-semibold text-secondary-wh40k sm:flex-1 sm:basis-80">
            <label>
              Lap
              <select
                className={input}
                value={selectedLoop ?? ''}
                onChange={(e) => setLoopIndex(Number(e.currentTarget.value))}
              >
                {loops.map((item) => (
                  <option key={item} value={item}>
                    Lap {lap(item)}
                  </option>
                ))}
              </select>
            </label>
            <label className="min-w-0">
              Boss stage
              <select
                ref={stageSelect}
                className={input}
                value={stage?.key ?? 'all'}
                onChange={(e) => setStageKey(e.currentTarget.value)}
              >
                <option value="all">All stages</option>
                {columns.map((c) => (
                  <option key={c.key} value={c.key}>
                    {c.label}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <SegmentedToggle<BossMetric>
            label="Boss metric"
            value={metric}
            onChange={setMetric}
            options={metrics}
            className="w-full sm:w-auto [&>button]:min-h-11 [&>button]:px-2 [&>button]:text-xs sm:[&>button]:px-4 sm:[&>button]:text-sm"
          />
          <label className="inline-flex min-h-11 cursor-pointer items-center gap-2 text-sm font-medium text-primary-wh40k">
            <input
              type="checkbox"
              className="size-5 accent-(--accent)"
              checked={byDamage ? includeFinishers : includeSideBosses}
              onChange={(e) =>
                byDamage
                  ? setFinishers(e.currentTarget.checked)
                  : setSides(e.currentTarget.checked)
              }
            />
            {byDamage ? 'Include finishers' : 'Include side bosses'}
          </label>
        </div>
      </Panel>
      <Panel>
        {stage ? (
          <div className="mb-3 flex flex-wrap items-center gap-2">
            <div className="flex min-w-0 flex-[1_1_13rem] items-center gap-3">
              <div aria-hidden className="size-16 shrink-0">
                <BossPortrait
                  key={stage.bossLabel}
                  size="medium"
                  variant="portrait"
                  lazy={false}
                  bossName={stage.bossLabel}
                />
              </div>
              <div aria-live="polite" aria-atomic className="min-w-0">
                <p className="text-xs font-semibold text-secondary-wh40k">
                  Lap {selectedLoop !== null ? lap(selectedLoop) : '—'} ·{' '}
                  {stage.rarity} {stage.set + 1}
                </p>
                <h2 className="text-lg font-bold wrap-anywhere text-primary-wh40k">
                  {stage.bossLabel}
                </h2>
              </div>
            </div>
            <div className="flex w-full items-center gap-1.5 sm:w-auto">
              <button
                type="button"
                onClick={() => selectStage('all')}
                className={button + ' mr-auto'}
              >
                <LayoutGrid aria-hidden className="size-4" />
                All stages
              </button>
              <button
                type="button"
                aria-label="Previous stage"
                className={button}
                disabled={index <= 0}
                onClick={() => setStageKey(columns[index - 1]?.key ?? null)}
              >
                <ArrowLeft aria-hidden className="size-4" />
              </button>
              <button
                type="button"
                aria-label="Next stage"
                className={button}
                disabled={index === columns.length - 1}
                onClick={() => setStageKey(columns[index + 1]?.key ?? null)}
              >
                <ArrowRight aria-hidden className="size-4" />
              </button>
            </div>
          </div>
        ) : (
          <h2 className="mb-2 text-lg font-bold text-primary-wh40k">{title}</h2>
        )}
        <p className="mb-2 text-xs leading-relaxed text-secondary-wh40k">
          {stage ? title + '. ' : 'Select a stage heading to compare guilds. '}
          {byDamage
            ? 'Higher is better. Only main boss attacks count.'
            : 'Fewer tokens is better. Live fights are unranked.'}
        </p>
        {stage ? (
          <Stage
            standings={bossStandings(matrices, stage.key, metric)}
            name={name}
            title={title}
          />
        ) : (
          <Grid
            matrices={matrices}
            name={name}
            title={title}
            metric={metric}
            selectStage={selectStage}
          />
        )}
      </Panel>
    </div>
  )
}

type Display = { name: (guild: string) => string; title: string }
function Value({ row }: { row?: BossStanding }) {
  if (row?.value == null) return <span aria-label="No value">—</span>
  return (
    <span className="inline-flex flex-wrap items-center justify-end gap-1.5 font-semibold text-primary-wh40k tabular-nums">
      {row.live && (
        <span className="rounded border border-(--card-border) px-1 text-xs font-medium">
          Live
        </span>
      )}
      {numbers.format(row.value)}
    </span>
  )
}

function Stage({
  standings,
  name,
  title
}: Display & { standings: BossStanding[] }) {
  const max = standings.reduce((n, r) => Math.max(n, r.value ?? 0), 0)
  return (
    <ol aria-label={title} className="divide-y divide-(--card-border)">
      {standings.map((row) => (
        <li
          key={row.guild}
          className="grid grid-cols-[2rem_minmax(0,1fr)_auto] items-center gap-x-2 gap-y-1.5 py-2.5 text-sm text-primary-wh40k md:grid-cols-[2rem_minmax(0,1fr)_minmax(0,2fr)_8rem] md:gap-4"
        >
          <span
            className={
              'row-span-2 grid size-8 place-items-center rounded-full text-xs font-bold tabular-nums md:row-span-1 ' +
              (row.rank === 1
                ? 'bg-linear-to-r/srgb from-(--cta-from) to-(--cta-to) text-on-cta-wh40k'
                : 'bg-(--hover-bg)')
            }
          >
            <span className="sr-only">{row.rank ? 'Rank ' : 'Unranked'}</span>
            {row.rank ?? '–'}
          </span>
          <span className="font-medium wrap-anywhere">{name(row.guild)}</span>
          <div className="text-right md:order-last">
            <Value row={row} />
          </div>
          <div className="col-span-2 min-w-0 md:col-span-1">
            {row.value !== null && (
              <BarMeter
                animate={false}
                size="xs"
                value={max > 0 ? (row.value / max) * 100 : 0}
                ariaLabel={name(row.guild) + ' relative to highest value'}
              />
            )}
          </div>
        </li>
      ))}
    </ol>
  )
}

function Grid({
  matrices,
  name,
  title,
  metric,
  selectStage
}: Display & {
  matrices: ClusterBossMatrices
  metric: BossMetric
  selectStage: (key: string) => void
}) {
  const column = (c: BossColumn): DataTableColumn<string> => {
    const rows = bossStandings(matrices, c.key, metric)
    const ranked = rows.filter((row) => row.rank !== null)
    const high = rows.reduce((n, r) => Math.max(n, r.value ?? 0), 0)
    const cells = new Map(rows.map((row) => [row.guild, row]))
    return {
      key: c.key,
      align: 'right',
      sortable: false,
      headerTitle: c.label,
      header: (
        <button
          type="button"
          className="inline-flex min-h-11 min-w-20 items-center justify-end gap-2 rounded-lg px-1 text-xs font-semibold text-primary-wh40k hover:bg-(--hover-bg) hover:underline"
          onClick={() => selectStage(c.key)}
        >
          <span aria-hidden>
            <BossPortrait size="small" bossName={c.bossLabel} />
          </span>
          <span>
            <span className="sr-only">Compare </span>
            {c.levelLabel}
            <span className="sr-only"> · {c.bossLabel}</span>
          </span>
        </button>
      ),
      render: (guild) => {
        const row = cells.get(guild)
        const intensity = row?.rank ? 1 - (row.rank - 1) / ranked.length : 0
        return (
          <div
            className="relative flex min-h-9 items-center justify-end gap-2 rounded-md px-2 py-1 text-sm"
            style={{
              backgroundColor:
                'color-mix(in srgb, var(--accent) ' +
                Math.round(intensity * 14) +
                '%, transparent)'
            }}
          >
            {row?.rank && (
              <span
                className={
                  row.rank === 1
                    ? 'mr-auto text-xs font-bold text-primary-wh40k'
                    : 'sr-only'
                }
              >
                <span className="sr-only">Rank </span>
                <span aria-hidden>#</span>
                {row.rank}
              </span>
            )}
            <Value row={row} />
            {row?.value != null && row.value > 0 && high > 0 && (
              <span
                aria-hidden
                className="absolute bottom-0 left-0 h-0.5 rounded-full bg-(--accent)"
                style={{ width: (row.value / high) * 100 + '%' }}
              />
            )}
          </div>
        )
      }
    }
  }
  return (
    <DataTable<string>
      rows={matrices.guilds}
      rowKey={(guild) => guild}
      density="compact"
      stickyHeader
      stickyFirstColumn
      aria-label={title + ' by stage'}
      columns={[
        {
          key: 'guild',
          header: 'Guild',
          rowHeader: true,
          sortValue: name,
          render: (guild) => (
            <span className="block w-24 text-sm font-semibold wrap-anywhere text-primary-wh40k xl:w-36">
              {name(guild)}
            </span>
          )
        },
        ...matrices.columns.map(column)
      ]}
    />
  )
}

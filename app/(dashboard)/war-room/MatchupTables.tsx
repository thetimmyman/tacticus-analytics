import { useState } from 'react'
import { ChevronRight } from 'lucide-react'
import {
  Badge,
  Chip,
  DataTable,
  Panel,
  type DataTableColumn
} from '@tacticus/ui-kit'
import { BarMeter } from '@/app/components/ui/BarMeter'
import { LOW_SAMPLE_BATTLES } from '@/app/lib/war/meta-insights/matchup-grid'
import {
  BOUNCE_RISK_RATE,
  formatCount,
  type RankedAttack,
  type Rate
} from '@/app/lib/war/meta-insights/meta-insights'
import { teamStates } from './team-status'
import { LEVEL_FLOOR, sampleText, percent } from './snapshot-text'
import type { MetaTeam, TeamStatus } from './types'
type Attack = RankedAttack<MetaTeam> & { status: TeamStatus }
type Placement = {
  team: MetaTeam
  teamType: string | null
  levels: Record<string, Rate | null>
}
const frame =
  'lg:overflow-hidden lg:rounded-xl lg:border lg:border-(--card-border) lg:bg-(--card-bg)'
const table =
  'table-fixed [&_th]:whitespace-normal! [&_th[scope=row]]:py-2! [&_td]:py-2! [&_thead_button]:px-1!'
export function Status({ value }: { value: TeamStatus }) {
  const item = teamStates[value]
  return (
    <Badge className="text-xs font-semibold" variant={item.variant}>
      {item.label}
    </Badge>
  )
}
function ClearRate({ row }: { row: Attack }) {
  const value = row.matchup
  if (!value)
    return <span className="text-sm text-secondary-wh40k">no data</span>
  const risk = value.rate < BOUNCE_RISK_RATE
  return (
    <div className="min-w-0 space-y-1">
      <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5">
        <strong className="text-sm tabular-nums">{percent(value.rate)}</strong>
        {risk && (
          <Chip tone="warn" icon={null}>
            Below 70%
          </Chip>
        )}
      </div>
      <BarMeter
        value={100 * value.rate}
        size="xs"
        tone={risk ? 'warning' : 'accent'}
        ariaLabel={row.team.name + ' type clear rate'}
        animate={false}
      />
    </div>
  )
}

function Hold({ entry }: { entry?: Rate | null }) {
  return entry ? (
    <div className="flex min-w-0 flex-col gap-1 tabular-nums">
      <strong className="text-sm">{percent(entry.rate)}</strong>
      <BarMeter
        value={100 * entry.rate}
        ariaLabel="Hold rate"
        size="xs"
        animate={false}
      />
      <span className="text-xs text-secondary-wh40k">
        {formatCount(entry.battles)}
        <span className="sr-only"> battles</span>
      </span>
    </div>
  ) : (
    <span className="text-sm text-secondary-wh40k">
      —<span className="sr-only">No reported rate</span>
    </span>
  )
}

type Inspect = (teamId: string) => void
function teamLabel(inspect: Inspect) {
  return function renderLabel(row: Attack | Placement) {
    return (
      <button
        type="button"
        aria-haspopup="dialog"
        onClick={() => inspect(row.team.id)}
        className="flex min-h-11 min-w-11 max-w-full items-center gap-1 rounded-md py-1 text-left text-sm text-primary-wh40k hover:underline focus-visible:outline-2 focus-visible:outline-(--primary)"
      >
        <span className="min-w-0">
          <span className="block font-semibold wrap-anywhere">
            {row.team.name}
          </span>
          <span className="block text-xs font-normal text-secondary-wh40k">
            {row.teamType ?? 'Unclassified'}
          </span>
        </span>
        <ChevronRight aria-hidden className="size-4 shrink-0" />
      </button>
    )
  }
}
export function AttackResults({
  shown,
  inspect
}: {
  shown: Attack[]
  inspect: Inspect
}) {
  const label = teamLabel(inspect)
  const [attackSort, sortByAttack] = useState<{
    key: string
    direction: 'asc' | 'desc'
  }>({ key: 'rate', direction: 'desc' })
  const missingRate = attackSort.direction === 'asc' ? Infinity : -1
  const columns: DataTableColumn<Attack>[] = [
    {
      key: 'team',
      header: 'Offense team',
      rowHeader: true,
      headerClassName: 'w-[33%]',
      sortValue: (r) => r.team.name,
      render: label
    },
    {
      key: 'status',
      header: 'Readiness',
      headerClassName: 'w-31',
      sortValue: (r) => -teamStates[r.status].order,
      render: (r) => <Status value={r.status} />
    },
    {
      key: 'rate',
      header: 'Clear rate',
      sortValue: (r) => r.matchup?.rate ?? missingRate,
      render: (r) => <ClearRate row={r} />
    },
    {
      key: 'battles',
      header: 'Battles',
      headerClassName: 'w-36',
      align: 'right',
      sortValue: (r) => r.matchup?.battles ?? missingRate,
      render: (r) =>
        r.matchup ? (
          <span className="text-sm tabular-nums">
            {formatCount(r.matchup.battles)}
            {r.matchup.battles < LOW_SAMPLE_BATTLES && (
              <span className="block text-xs text-secondary-wh40k">
                Small sample
              </span>
            )}
          </span>
        ) : (
          '—'
        )
    }
  ]

  return (
    <DataTable
      aria-label="Offense matchups"
      rows={shown}
      columns={columns}
      rowKey={(r) => r.team.id}
      density="compact"
      className={frame}
      tableClassName={table}
      sort={attackSort}
      onSortChange={sortByAttack}
      mobileCard={(r) => (
        <div className="min-w-0 space-y-1.5">
          <div className="flex flex-wrap items-center justify-between gap-x-2">
            <div className="min-w-0 flex-1 basis-32">{label(r)}</div>
            <Status value={r.status} />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-secondary-wh40k">
            <span>Clear rate</span>
            {r.matchup && <span>{sampleText(r.matchup)}</span>}
          </div>
          <ClearRate row={r} />
        </div>
      )}
      empty={
        <p role="status" className="py-6 text-center text-sm">
          No teams match. Reset your filters to see all attacks.
        </p>
      }
    />
  )
}
export function DefenseByLevel({
  defenders,
  levels,
  inspect
}: {
  defenders: Placement[]
  levels: string[]
  inspect: Inspect
}) {
  const label = teamLabel(inspect)
  const [holdSort, sortByHold] = useState<{
    key: string
    direction: 'asc' | 'desc'
  }>({ key: 'team', direction: 'asc' })
  const placement: DataTableColumn<Placement>[] = [
    {
      key: 'team',
      header: 'Defense team',
      rowHeader: true,
      headerClassName: 'w-[30%]',
      sortValue: (r) => r.team.name,
      render: label
    },
    ...levels.map((level): DataTableColumn<Placement> => ({
      key: level,
      header: 'Level ' + level,
      align: 'right',
      sortValue: (r) =>
        r.levels[level]?.rate ?? (holdSort.direction === 'asc' ? Infinity : -1),
      render: (r) => <Hold entry={r.levels[level]} />
    }))
  ]

  return (
    <div className="space-y-2 pt-1">
      <h3 className="text-base font-semibold">Defense by battlefield level</h3>
      <p className="text-xs text-secondary-wh40k">
        Hold rate and battle count for each defense type. A dash means the
        report has no rate. Each level needs at least {LEVEL_FLOOR} battles.
      </p>
      {defenders.length && levels.length ? (
        <DataTable
          aria-label="Defense hold rates"
          sort={
            holdSort.key === 'team' || levels.includes(holdSort.key)
              ? holdSort
              : { key: 'team', direction: 'asc' }
          }
          onSortChange={sortByHold}
          density="compact"
          rows={defenders}
          columns={placement}
          rowKey={(r) => r.team.id}
          tableClassName={table}
          className={frame}
          mobileCard={(r) => (
            <div className="space-y-2">
              {label(r)}
              <div className="grid grid-cols-[repeat(auto-fit,minmax(2.875rem,1fr))] gap-1.5">
                {levels.map((level) => (
                  <div key={level} className="min-w-0 space-y-1 text-right">
                    <p className="text-xs">Level {level}</p>
                    <Hold entry={r.levels[level]} />
                  </div>
                ))}
              </div>
            </div>
          )}
        />
      ) : (
        <Panel>
          <p role="status" className="text-sm">
            {!defenders.length
              ? 'No shared defense teams yet.'
              : 'No levels have enough battles to compare yet.'}
          </p>
        </Panel>
      )}
    </div>
  )
}

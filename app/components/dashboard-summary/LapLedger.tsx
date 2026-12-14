'use client'

import { Chip, DataTable, Panel, type DataTableColumn } from '@tacticus/ui-kit'
import { formatNumber } from '@tacticus/app-core/formatters'
import { BarMeter, MetricBar } from '@/app/components/ui'
import type { LapLedgerRow } from '@/app/components/dashboard-summary/model'

export type LapLedgerState = 'loading' | 'unavailable' | 'ready'

export interface LapLedgerProps {
  state: LapLedgerState
  rows: LapLedgerRow[]
  /** Whether the season shown is the newest one, so the last lap is still being played. */
  isLatestSeason?: boolean
  season: string
  /** Rarities the token figures cover. */
  rarities?: readonly string[]
}

const NOT_RECORDED = 'Not recorded'

const progressOf = (row: LapLedgerRow) =>
  row.bossesInLap > 0 ? (row.bossesHit / row.bossesInLap) * 100 : 0

const damageText = (value: number | null) =>
  value === null ? NOT_RECORDED : formatNumber(value)
const tokenText = (value: number | null) =>
  value === null ? NOT_RECORDED : formatNumber(value, 0)
const perTokenText = (value: number | null) =>
  value === null ? NOT_RECORDED : formatNumber(value)

const bossText = (row: LapLedgerRow) =>
  `${row.bossesHit}/${row.bossesInLap} bosses`

/**
 * One dense row per lap of the season, from figures the dashboard already holds.
 * Phone cards and desktop rows come from the same rows in the same order.
 */
export function LapLedger({
  state,
  rows,
  isLatestSeason = true,
  season,
  rarities = []
}: LapLedgerProps) {
  const markerLabel = isLatestSeason ? 'Current' : 'Last lap'
  // The damage-by-lap report covers Legendary and Mythic even when the
  // token request changes scope. A ratio requires the same set of battles.
  const comparable =
    !rarities.length ||
    (rarities.length === 2 &&
      rarities.includes('Legendary') &&
      rarities.includes('Mythic'))
  const meta = (
    <>
      Season {season} · Legendary and Mythic damage
      {rarities.length > 0 && ` · tokens counted for ${rarities.join(', ')}`}
      {!comparable && (
        <span className="mt-1 block">
          Per-token damage requires only Legendary and Mythic together.
        </span>
      )}
    </>
  )

  const currentChip = (row: LapLedgerRow) =>
    row.isCurrent ? <Chip tone="accent">{markerLabel}</Chip> : null

  const columns: DataTableColumn<LapLedgerRow>[] = [
    {
      key: 'lap',
      header: 'Lap',
      sortValue: (row) => row.lap,
      render: (row) => (
        <span className="inline-flex items-center gap-1.5 font-semibold text-primary-wh40k">
          Lap {row.lap}
          {currentChip(row)}
        </span>
      )
    },
    {
      key: 'bosses',
      header: 'Bosses',
      headerTitle: 'Bosses with a recorded result, out of a full lap',
      sortValue: (row) => progressOf(row),
      render: (row) => (
        <span className="flex min-w-32 items-center gap-2">
          <BarMeter
            className="min-w-16 flex-1"
            value={progressOf(row)}
            size="xs"
            animate={false}
            ariaLabel={`Lap ${row.lap}: ${bossText(row)}`}
          />
          <span className="shrink-0 tabular-nums text-xs text-secondary-wh40k">
            {row.bossesHit}/{row.bossesInLap}
          </span>
        </span>
      )
    },
    {
      key: 'damage',
      header: 'Damage',
      align: 'right',
      sortValue: (row) => row.totalDamage ?? -1,
      render: (row) => (
        <span className="font-mono font-semibold tabular-nums text-primary-wh40k">
          {damageText(row.totalDamage)}
        </span>
      )
    },
    {
      key: 'tokens',
      header: 'Tokens',
      align: 'right',
      sortValue: (row) => row.tokens ?? -1,
      render: (row) => (
        <span className="font-mono tabular-nums">{tokenText(row.tokens)}</span>
      )
    },
    {
      key: 'perToken',
      header: 'Avg per token',
      align: 'right',
      sortValue: (row) => row.damagePerToken ?? -1,
      render: (row) => (
        <span className="font-mono tabular-nums">
          {perTokenText(row.damagePerToken)}
        </span>
      )
    }
  ]

  let body
  if (state === 'loading') {
    body = (
      <div
        role="status"
        aria-label="Loading lap ledger"
        className="space-y-1.5 p-(--kit-pad)"
      >
        {['a', 'b', 'c'].map((id) => (
          <div
            key={id}
            className="h-6 animate-pulse rounded-sm bg-(--bg-secondary)"
          />
        ))}
      </div>
    )
  } else if (state === 'unavailable') {
    body = (
      <div role="alert" className="p-(--kit-pad) text-sm">
        <p className="font-semibold text-primary-wh40k">
          Lap ledger unavailable
        </p>
        <p className="text-secondary-wh40k">
          Lap figures could not be loaded. Reload the page to try again.
        </p>
      </div>
    )
  } else if (rows.length === 0) {
    body = (
      <div role="status" className="p-(--kit-pad) text-sm">
        <p className="font-semibold text-primary-wh40k">No laps recorded yet</p>
        <p className="text-secondary-wh40k">
          Laps appear here once the guild records a raid result this season.
        </p>
      </div>
    )
  } else {
    body = (
      <div className="p-(--kit-pad) lg:p-0">
        <DataTable
          rows={rows}
          columns={
            comparable
              ? columns
              : columns.filter((column) => column.key !== 'perToken')
          }
          rowKey={(row) => `lap-${row.lap}`}
          defaultSort={{ key: 'lap', direction: 'asc' }}
          tableClassName="[&_td]:py-1.5"
          stickyHeader
          maxHeight="var(--ledger-max)"
          rowClassName={(row) =>
            row.isCurrent
              ? '!bg-[color-mix(in_srgb,var(--accent)_7%,transparent)] shadow-[inset_2px_0_0_var(--accent)]'
              : undefined
          }
          mobileCard={(row) => (
            <MetricBar
              className="!p-0"
              label={`Lap ${row.lap}`}
              meta={
                <span className="inline-flex items-center gap-1.5">
                  {bossText(row)}
                  {currentChip(row)}
                </span>
              }
              value={progressOf(row)}
              stats={[
                {
                  key: 'damage',
                  label: 'Damage',
                  value: damageText(row.totalDamage)
                },
                {
                  key: 'tokens',
                  label: 'Tokens',
                  value: tokenText(row.tokens)
                },
                ...(comparable
                  ? [
                      {
                        key: 'perToken',
                        label: 'Per token',
                        value: perTokenText(row.damagePerToken)
                      }
                    ]
                  : [])
              ]}
            />
          )}
        />
      </div>
    )
  }

  return (
    <Panel
      title="Lap ledger"
      meta={meta}
      flush
      className="[--ledger-max:none] lg:[--ledger-max:24rem]"
      headingLevel={2}
      data-testid="lap-ledger"
    >
      {body}
    </Panel>
  )
}

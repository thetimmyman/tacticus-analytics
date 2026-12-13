'use client'

import { useId, useState } from 'react'
import { ChevronDown, ChevronRight } from 'lucide-react'
import { DataTable, Panel, type DataTableColumn } from '@tacticus/ui-kit'
import { ModalShell } from '@/app/components/ui/ModalShell'
import type { WarPointsRow, WarPointsSummary } from './war-analytics-types'
import { number, difference } from './metric-values'
import { MetricSearch, useMetricSearch } from './MetricSearch'

function Breakdown({
  row: r,
  name,
  close
}: {
  row: WarPointsRow
  name: string
  close: () => void
}) {
  const title = useId()
  const groups = [
    {
      title: 'Successful first hits',
      rows: {
        'No units lost': r.cnt16,
        'One lost': r.cnt14,
        'Two lost': r.cnt12,
        'Three or more lost': r.cnt11
      }
    },
    { title: 'Follow-up wins', rows: { Cleanups: r.cln } },
    {
      title: 'Failed attacks',
      rows: { 'Without Medicae': r.failN, 'With Medicae': r.failM }
    }
  ]
  return (
    <ModalShell
      onClose={close}
      titleId={title}
      closeLabel="Close score details"
    >
      <div>
        <h2 className="text-lg font-semibold wrap-anywhere" id={title}>
          {name}
        </h2>
        <p className="text-sm text-secondary-wh40k">
          {r.wars} {r.wars === 1 ? 'war' : 'wars'} · {r.suc} wins in{' '}
          {r.attempts} attacks
        </p>
      </div>
      <div className="rounded-lg border border-(--card-border) p-3">
        <p className="text-lg font-bold tabular-nums">
          {number(r.total)} War Points
        </p>
        <p className="text-sm tabular-nums">
          {number(r.atk)} attack · {difference(r.buf)} buff ·{' '}
          {difference(r.bon)} bonus · {difference(r.tok)} penalty
        </p>
      </div>
      {groups.map((g) => (
        <section key={g.title}>
          <h3 className="mb-1 text-sm font-semibold">{g.title}</h3>
          <dl className="divide-y divide-(--card-border) border-y border-(--card-border) text-sm">
            {Object.entries(g.rows).map(([label, count]) => (
              <div
                key={label}
                className="flex flex-wrap justify-between gap-1 py-1.5"
              >
                <dt className="text-secondary-wh40k">{label}</dt>
                <dd className="font-semibold tabular-nums">{count}</dd>
              </div>
            ))}
          </dl>
        </section>
      ))}
      <button
        type="button"
        className="min-h-11 w-full rounded-lg border border-(--card-border) text-sm font-semibold hover:bg-(--hover-bg)"
        onClick={close}
      >
        Done
      </button>
    </ModalShell>
  )
}

function Rules() {
  return (
    <details className="group rounded-lg border border-(--card-border) px-3 text-sm">
      <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 font-semibold hover:underline">
        How points add up
        <ChevronDown
          aria-hidden="true"
          className="size-4 group-open:rotate-180"
        />
      </summary>
      <dl className="grid gap-x-5 gap-y-2 border-t border-(--card-border) py-3 text-secondary-wh40k md:grid-cols-2">
        <div>
          <dt className="font-semibold text-primary-wh40k">Attacks</dt>
          <dd>
            A first hit that clears the team earns 7 with no units lost, 6 with
            one lost, or 5 with more. A cleanup earns 5. A failed attack earns
            1.
          </dd>
        </div>
        <div>
          <dt className="font-semibold text-primary-wh40k">Medicae</dt>
          <dd>
            A win adds 2 per active Medicae buff. A failure with any Medicae
            buff adds 1 in total.
          </dd>
        </div>
        <div>
          <dt className="font-semibold text-primary-wh40k">Bonus</dt>
          <dd>Nine wins in one war earn 5 more points. Ten or more earn 10.</dd>
        </div>
        <div>
          <dt className="font-semibold text-primary-wh40k">Penalty</dt>
          <dd>
            Each unused token costs 1 of your points, starting from 10 tokens
            per war you attacked in. No attacks in a war means no penalty for
            it.
          </dd>
        </div>
      </dl>
    </details>
  )
}

export function WarPointsTable({
  warPoints,
  deselectedCount,
  warsCount
}: {
  warPoints: WarPointsSummary
  deselectedCount: number
  warsCount: number
}) {
  const [selected, open] = useState<WarPointsRow | null>(null)
  const players = warPoints.players
  const { labelFor, found, query, search } = useMetricSearch(
    players,
    (p) => p.player
  )
  const largest = Math.max(1, ...players.map((p) => Math.abs(p.total)))
  const player = (p: WarPointsRow) => (
    <div className="min-w-0 space-y-1.5">
      <span className="block font-semibold text-primary-wh40k wrap-anywhere">
        {labelFor(p.player)}
      </span>
      <div className="h-1 rounded-full bg-(--card-border)" aria-hidden="true">
        <div
          data-score-bar=""
          className={
            'h-full rounded-full ' +
            (p.total < 0 ? 'bg-(--danger)' : 'bg-(--accent)')
          }
          style={{ width: (100 * Math.abs(p.total)) / largest + '%' }}
        />
      </div>
    </div>
  )
  const score = (p: WarPointsRow) => (
    <button
      aria-haspopup="dialog"
      className="inline-flex min-h-11 min-w-11 items-center justify-end gap-1 rounded-md px-1 font-bold text-primary-wh40k tabular-nums hover:bg-(--hover-bg)"
      type="button"
      onClick={() => open(p)}
    >
      <span className="sr-only">Score details for {labelFor(p.player)} · </span>
      {number(p.total)}
      <ChevronRight aria-hidden="true" className="size-4" />
    </button>
  )
  // Keep participants ahead of the unscored roster, including negative totals.
  const columns: DataTableColumn<WarPointsRow>[] = [
    {
      key: 'player',
      header: 'Player',
      rowHeader: true,
      sortable: false,
      className: 'min-w-28 max-w-64',
      render: player
    },
    {
      key: 'total',
      header: 'Points',
      sortable: false,
      align: 'right',
      render: score
    },
    {
      key: 'attempts',
      header: 'Attacks',
      sortable: false,
      align: 'right',
      render: (p) => number(p.attempts)
    },
    {
      key: 'suc',
      header: 'Wins',
      sortable: false,
      align: 'right',
      render: (p) => number(p.suc)
    },
    {
      key: 'atk',
      header: 'Attack pts',
      sortable: false,
      align: 'right',
      render: (p) => number(p.atk)
    },
    {
      key: 'buf',
      header: 'Buff',
      sortable: false,
      align: 'right',
      render: (p) => difference(p.buf)
    },
    {
      key: 'bon',
      header: 'Bonus',
      sortable: false,
      align: 'right',
      render: (p) => difference(p.bon)
    },
    {
      key: 'tok',
      header: 'Penalty',
      sortable: false,
      align: 'right',
      render: (p) => difference(p.tok)
    }
  ]
  return (
    <Panel
      title="Player totals"
      headingLevel={2}
      meta={
        number(warPoints.totalAttempts) +
        ' attacks · ' +
        (warsCount - deselectedCount) +
        ' of ' +
        warsCount +
        ' wars · Select a score for details.'
      }
    >
      <div className="space-y-3 text-primary-wh40k">
        <Rules />
        {!warPoints.totalAttempts ? (
          <p className="text-sm text-secondary-wh40k">
            No completed guild attacks yet.
          </p>
        ) : (
          <>
            <MetricSearch
              search={search}
              shown={found.length}
              query={query}
              total={players.length}
            />
            {found.length > 0 && (
              <DataTable
                aria-label="War Points"
                rows={found}
                columns={columns}
                rowKey={(row) => row.playerId}
                density="compact"
                stickyFirstColumn
                mobileCard={(row) => (
                  <div className="space-y-2 text-sm text-primary-wh40k">
                    <div className="flex items-center justify-between gap-3">
                      <div className="min-w-0 flex-1">{player(row)}</div>
                      {score(row)}
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-secondary-wh40k">
                      <span>
                        {row.suc} wins in {row.attempts} attacks
                      </span>
                      <span>
                        {row.wars} {row.wars === 1 ? 'war' : 'wars'}
                      </span>
                    </div>
                    <dl className="grid grid-cols-4 gap-1 border-t border-(--card-border) pt-2">
                      {Object.entries({
                        Attack: number(row.atk),
                        Buff: difference(row.buf),
                        Bonus: difference(row.bon),
                        Penalty: difference(row.tok)
                      }).map(([k, v]) => (
                        <div key={k}>
                          <dt className="text-xs text-secondary-wh40k">{k}</dt>
                          <dd className="font-semibold tabular-nums">{v}</dd>
                        </div>
                      ))}
                    </dl>
                  </div>
                )}
              />
            )}
          </>
        )}
        {selected && (
          <Breakdown
            row={selected}
            name={labelFor(selected.player)}
            close={() => open(null)}
          />
        )}
      </div>
    </Panel>
  )
}

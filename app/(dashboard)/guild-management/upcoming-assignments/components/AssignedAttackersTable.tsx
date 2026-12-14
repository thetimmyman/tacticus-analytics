'use client'

import { useId, useState, useRef, useEffect, type ReactNode } from 'react'
import { ArrowUpRight, ChevronDown, Search, X } from 'lucide-react'
import { formatNumber } from '@/app/lib/utils/number-format'
import { getBossDisplayName } from '@/app/lib/resolvers/boss-identity'
import { useMemberLabels } from '@/app/hooks/useMemberLabels'
import { PlayerLink } from '@/app/components/ui/PlayerLink'
import { PlayerCell } from './PlayerCell'
import type { CurrentBossAssignmentRow } from './CurrentBossAssignmentsPanel'
import { assignmentStatus, type AssignmentStatus } from './assignment-stage'

interface Context {
  season: string
  live: boolean
  attacksMissing: boolean
  guildCode?: string
  avatarMap: Map<string, string | null>
}

const statusLabels: Record<AssignmentStatus, string> = {
  defeated: 'Defeated',
  complete: 'Complete',
  pending: 'Balance unknown',
  ready: 'Ready',
  waiting: 'Waiting',
  planned: 'Planned',
  unknown: 'Usage unknown'
}

const exact = (value: number | null) =>
  value == null || !Number.isFinite(value) ? 'Unavailable' : formatNumber(value)

function AssignmentRow({
  row,
  context
}: {
  row: CurrentBossAssignmentRow
  context: Context
}) {
  const { live, attacksMissing, avatarMap, guildCode, season } = context
  const [expanded, open] = useState(false)
  const detailId = useId()
  const item = useRef<HTMLLIElement>(null)
  useEffect(() => {
    if (expanded)
      item.current?.scrollIntoView?.({ block: 'nearest', behavior: 'instant' })
  }, [expanded])
  const status = assignmentStatus(row, live, attacksMissing)
  const used = live && !attacksMissing ? row.used : null
  const target = getBossDisplayName(row.target)
  const extra = used == null ? 0 : Math.max(used - row.planned, 0)
  const details = [
    { name: 'Planned turns', value: exact(row.planned) },
    ...(live
      ? [
          { name: 'Turns used', value: exact(used) },
          { name: 'Tokens available', value: exact(row.tokensAvailable) },
          {
            name: 'Next token',
            value:
              row.timeToNextToken === 'Ready'
                ? 'At cap'
                : row.timeToNextToken || 'Unavailable'
          },
          {
            name: 'Actual damage',
            value: exact(used == null ? null : row.actualDamage)
          },
          { name: 'Target HP', value: exact(row.targetRemainingHp) }
        ]
      : []),
    { name: 'Avg. damage', value: exact(row.avgDamage) },
    {
      name: live ? 'Est. HP after turns' : 'Est. HP after stage',
      value: exact(live && attacksMissing ? null : row.estHpRemaining)
    }
  ]
  return (
    <li ref={item}>
      <button
        type="button"
        aria-expanded={expanded}
        aria-controls={detailId}
        onClick={() => open(!expanded)}
        className="group grid min-h-14 w-full grid-cols-[minmax(0,1fr)_auto_1rem] items-center gap-2 px-(--kit-pad) py-2.5 text-left @min-[45rem]/lineup:py-1.5 text-sm text-primary-wh40k hover:bg-(--hover-bg) focus-visible:outline-offset-[-3px] aria-expanded:bg-(--hover-bg) @min-[45rem]/lineup:grid-cols-[minmax(0,1.45fr)_minmax(0,1.2fr)_4.5rem_5.5rem_6.5rem_minmax(6rem,0.9fr)_1rem]"
      >
        <span className="min-w-0">
          <PlayerCell
            playerId={row.playerId}
            displayName={row.displayName}
            avatarMap={avatarMap}
          />
          <span className="ml-10 block text-xs wrap-anywhere text-secondary-wh40k @min-[45rem]/lineup:hidden">
            {target}
            {row.cascadedFromTarget && ' · Redirected'}
          </span>
        </span>
        <span className="hidden min-w-0 wrap-anywhere @min-[45rem]/lineup:block">
          {target}
          {row.cascadedFromTarget && (
            <span className="block text-xs text-secondary-wh40k">
              From {getBossDisplayName(row.cascadedFromTarget)}
            </span>
          )}
        </span>
        <span className="hidden text-right font-medium tabular-nums @min-[45rem]/lineup:block">
          <span className="sr-only">{live ? 'Available ' : 'Planned '}</span>
          {live ? (row.tokensAvailable ?? '—') : row.planned}
        </span>
        <span className="hidden text-right tabular-nums @min-[45rem]/lineup:block">
          <span className="sr-only">
            {live ? 'Used of planned ' : 'Average damage '}
          </span>
          {live
            ? (used ?? '—') + ' / ' + row.planned
            : row.avgDamage == null
              ? '—'
              : formatNumber(row.avgDamage, { style: 'compact' })}
        </span>
        <span className="hidden text-right font-medium tabular-nums @min-[45rem]/lineup:block">
          <span className="sr-only">{live ? 'Damage ' : 'Projected HP '}</span>
          {live
            ? used === null
              ? '—'
              : formatNumber(row.actualDamage, { style: 'compact' })
            : row.estHpRemaining == null
              ? '—'
              : formatNumber(row.estHpRemaining, { style: 'compact' })}
        </span>
        <span className="text-right text-xs tabular-nums @min-[45rem]/lineup:text-sm">
          <span className="flex items-center justify-end gap-1.5 font-semibold">
            {status === 'ready' && (
              <span
                aria-hidden
                className="size-2 rounded-full bg-(--success)"
              />
            )}
            {status === 'waiting' && (
              <span
                aria-hidden
                className="size-2 rounded-full bg-(--warning)"
              />
            )}
            {statusLabels[status]}
          </span>
          <span className="block text-secondary-wh40k">
            {!live || attacksMissing
              ? row.planned + ' planned'
              : status === 'defeated' || row.remaining === 0
                ? (used ?? 0) + ' used'
                : row.remaining + ' left'}
          </span>
          {extra > 0 && (
            <span className="block font-semibold">+{extra} unplanned</span>
          )}
        </span>
        <ChevronDown
          aria-hidden
          className="size-4 text-secondary-wh40k group-aria-expanded:rotate-180"
        />
      </button>
      <div
        hidden={!expanded}
        id={detailId}
        className="space-y-2 border-t border-(--card-border) bg-(--hover-bg) px-(--kit-pad) py-3"
      >
        {expanded && (
          <>
            {row.cascadedFromTarget && (
              <p className="text-sm">
                Redirected from {getBossDisplayName(row.cascadedFromTarget)} to{' '}
                {target}. The original target is expected to fall before this
                turn.
              </p>
            )}
            <dl className="grid grid-cols-2 gap-x-2 gap-y-3 text-sm @lg/lineup:grid-cols-4">
              {details.map(({ name, value }) => (
                <div key={name}>
                  <dt className="text-xs text-secondary-wh40k">{name}</dt>
                  <dd className="mt-0.5 font-semibold wrap-anywhere tabular-nums">
                    {value}
                  </dd>
                </div>
              ))}
            </dl>
            {!row.unknownMember && (
              <PlayerLink
                playerName={row.displayName}
                hideWhenUnavailable
                guild={guildCode}
                season={season}
                className="inline-flex min-h-11 items-center gap-1 text-sm font-semibold underline underline-offset-4"
              >
                Player report <ArrowUpRight aria-hidden className="size-4" />
              </PlayerLink>
            )}
          </>
        )}
      </div>
    </li>
  )
}

export function AssignedAttackersTable({
  rows,
  context,
  stageId,
  loading,
  status,
  filter,
  action
}: {
  rows: CurrentBossAssignmentRow[]
  context: Context
  stageId: string
  loading: boolean
  status: string
  filter: (value: string) => void
  action?: ReactNode
}) {
  const { live, attacksMissing } = context
  const { labelFor } = useMemberLabels()
  const searchBox = useRef<HTMLInputElement>(null)
  const [query, search] = useState('')

  const input = query.toLowerCase().trim()
  const selectedStatus = live && !attacksMissing ? status : 'all'
  const filtered = input !== '' || selectedStatus !== 'all'
  // Keep the plan in order. A redirected attack can share its final target with
  // an existing row from the same player, including after a search.
  const occurrences = new Map<string, number>()
  const visible = rows.flatMap((row) => {
    const level = assignmentStatus(row, live, attacksMissing)
    const key = JSON.stringify([
      row.playerId,
      row.targetId,
      row.cascadedFromTarget
    ])
    const occurrence = occurrences.get(key) ?? 0
    occurrences.set(key, occurrence + 1)
    if (
      input &&
      ![
        labelFor(row.displayName),
        row.displayName,
        getBossDisplayName(row.target)
      ].some((s) => s.toLowerCase().includes(input))
    )
      return []
    if (!(
      selectedStatus === 'all' ||
      level === selectedStatus ||
      (selectedStatus === 'left' &&
        row.remaining > 0 &&
        level !== 'defeated') ||
      (selectedStatus === 'unplanned' && row.unplanned)
    ))
      return []
    return [{ row, key: stageId + key + occurrence }]
  })
  const clear = () => {
    searchBox.current?.focus()
    search('')
    filter('all')
  }
  return (
    <section
      className="@container/lineup min-w-0 rounded-xl border border-(--card-border) bg-(--card-bg) text-sm text-primary-wh40k"
      aria-label="Attackers"
    >
      <div className="flex flex-wrap items-center gap-1.5 p-2.5">
        <div className="relative min-w-0 flex-1 basis-24 sm:max-w-sm">
          <Search
            aria-hidden
            className="absolute top-3.5 left-2.5 size-4 text-secondary-wh40k"
          />
          <input
            type="search"
            ref={searchBox}
            aria-label="Find player or target"
            placeholder={filtered ? 'Search' : 'Player or target'}
            value={query}
            onChange={(e) => search(e.target.value)}
            className="input-wh40k min-h-11 w-full min-w-0 rounded-lg border border-(--card-border) bg-(--bg-primary) py-2 pr-2 pl-8 text-sm text-primary-wh40k placeholder:text-secondary-wh40k"
          />
        </div>
        {live && !attacksMissing && (
          <select
            aria-label="Assignment status"
            value={status}
            onChange={(e) => filter(e.target.value)}
            className="input-wh40k min-h-11 min-w-0 rounded-lg border border-(--card-border) bg-(--bg-primary) px-2 text-sm text-primary-wh40k [--select-arrow-space:1.5rem] [background-size:16px_16px] [background-position:right_4px_center]"
          >
            <option value="all">All turns</option>
            <option value="ready">Ready</option>
            <option value="left">Turns left</option>
            <option value="waiting">Waiting</option>
            <option value="complete">Complete</option>
            <option value="defeated">Defeated</option>
            <option value="unplanned">Unplanned</option>
          </select>
        )}
        {filtered && (
          <button
            type="button"
            aria-label="Clear filters"
            className="flex min-h-11 min-w-11 items-center justify-center gap-1 rounded-lg text-sm hover:bg-(--hover-bg)"
            onClick={clear}
          >
            <X aria-hidden className="size-4" />
            <span className="hidden sm:inline">Clear</span>
          </button>
        )}
        <span
          role="status"
          className="text-xs text-secondary-wh40k tabular-nums max-sm:sr-only"
        >
          {visible.length}
          {filtered ? ' of ' + rows.length : ''}{' '}
          {visible.length === 1 ? 'assignment' : 'assignments'}
        </span>
        {action && <div className="ml-auto hidden sm:block">{action}</div>}
      </div>
      {loading ? (
        <p role="status" className="p-(--kit-pad) text-sm text-secondary-wh40k">
          Loading assignments…
        </p>
      ) : visible.length > 0 ? (
        <div>
          <div
            aria-hidden
            className="hidden grid-cols-[minmax(0,1.45fr)_minmax(0,1.2fr)_4.5rem_5.5rem_6.5rem_minmax(6rem,0.9fr)_1rem] items-end gap-2 border-t border-(--card-border) bg-(--surface-well) px-(--kit-pad) py-2 text-right font-mono text-micro font-semibold uppercase tracking-[0.08em] text-secondary-wh40k @min-[45rem]/lineup:grid"
          >
            <span className="text-left">Player</span>
            <span className="text-left">Target</span>
            <span>{live ? 'Available' : 'Planned'}</span>
            <span>{live ? 'Used / plan' : 'Avg. damage'}</span>
            <span>{live ? 'Damage' : 'Est. HP left'}</span>
            <span>Status</span>
          </div>
          <ul className="divide-y divide-(--card-border) border-t border-(--card-border)">
            {visible.map(({ row, key }) => (
              <AssignmentRow row={row} context={context} key={key} />
            ))}
          </ul>
        </div>
      ) : (
        <p className="border-t border-(--card-border) p-(--kit-pad) text-secondary-wh40k">
          {filtered
            ? 'No matching assignments. Clear filters or choose another stage.'
            : live
              ? 'No live assignments to show.'
              : 'No turns have been assigned to this stage.'}
        </p>
      )}
    </section>
  )
}

'use client'

import { useRef, useState } from 'react'
import { ChevronRight, ChevronLeft } from 'lucide-react'
import { DataTable, type DataTableColumn } from '@tacticus/ui-kit'
import { BossPortrait } from '@/app/components/ui/BossPortrait'
import { useMediaQuery } from '@/app/lib/hooks/useMediaQuery'
import { getBossDisplayName } from '@/app/lib/resolvers/boss-identity'
import type { PlannedSession } from '@/app/lib/boss-assignments/season-planner/planner-engine'
import { fieldClass, quietClass } from './plan-controls'
import { formatDateTime } from './planner-format'
import type { ScheduleWindow } from './planner-types'

function sessionTargets(session: PlannedSession) {
  const targets = new Map<
    string,
    { bossName: string; stage: string; count: number }
  >()
  for (const action of session.actions ?? []) {
    const key = [
      action.loopIndex,
      action.stageCode,
      action.encounterId,
      action.bossName
    ].join('.')
    const match = targets.get(key)
    if (match) match.count++
    else
      targets.set(key, {
        bossName: getBossDisplayName(action.bossName),
        stage:
          action.stageCode +
          (action.encounterId ? ' · Prime ' + action.encounterId : ''),
        count: 1
      })
  }
  return Array.from(targets.entries())
}

function Targets({ session }: { session: PlannedSession }) {
  const targets = sessionTargets(session)
  if (!targets.length)
    return (
      <span className="text-xs text-secondary-wh40k">
        {session.tokensSpent ? 'No target recorded' : 'No attack planned'}
      </span>
    )
  return (
    <div className="min-w-0 space-y-1">
      {targets.map(([targetKey, { bossName, stage, count }]) => (
        <div key={targetKey} className="flex min-w-0 items-center gap-2">
          <div className="shrink-0" aria-hidden="true">
            <BossPortrait bossName={bossName} size="small" />
          </div>
          <div className="min-w-0 wrap-anywhere">
            <p className="text-sm font-semibold whitespace-normal text-primary-wh40k">
              {bossName}
            </p>
            <p className="text-xs whitespace-normal text-secondary-wh40k">
              {stage} · {count} {count === 1 ? 'token' : 'tokens'}
            </p>
          </div>
        </div>
      ))}
    </div>
  )
}

interface Props {
  sessions: PlannedSession[]
  allSessions: PlannedSession[]
  selected: string
  onSelect: (player: string) => void
  timeZone: string
  hasMounted: boolean
  scheduleWindow: ScheduleWindow
  labelFor: (name: string) => string
  rosterNameById: Map<string, string>
}

const size = 12
export default function ScheduleSessions({
  sessions,
  allSessions,
  selected,
  onSelect,
  timeZone,
  hasMounted,
  scheduleWindow,
  labelFor,
  rosterNameById
}: Props) {
  const narrow = useMediaQuery('(max-width:767px)')
  const heading = useRef<HTMLHeadingElement>(null)
  const [page, setPage] = useState(0)
  const filtered = selected
    ? sessions.filter((session) => session.playerId === selected)
    : sessions
  const visible = filtered.slice(page * size, page * size + size)
  const display = (session: PlannedSession) =>
    labelFor(
      session.playerDisplayName?.trim() ||
        rosterNameById.get(session.playerId) ||
        'Unknown player'
    )
  const names = new Map(
    allSessions.map((session) => [session.playerId, display(session)])
  )
  const players = Array.from(names).sort((a, b) => a[1].localeCompare(b[1]))
  const at = (session: PlannedSession) =>
    formatDateTime(session.at, timeZone, hasMounted)
  const columns: DataTableColumn<PlannedSession>[] = [
    { key: 'at', header: 'At', sortable: false, render: at },
    {
      key: 'player',
      header: 'Player',
      sortable: false,
      render: (session) => (
        <span className="text-sm font-semibold whitespace-normal text-primary-wh40k wrap-anywhere">
          {display(session)}
        </span>
      )
    },
    {
      key: 'spent',
      header: 'Spent',
      sortable: false,
      render: (session) => session.tokensSpent
    },
    {
      key: 'held',
      header: 'Held',
      sortable: false,
      render: (session) => session.tokensHeld
    },
    {
      key: 'target',
      header: 'Target',
      sortable: false,
      render: (session) => <Targets session={session} />
    }
  ]
  const go = (value: number) => {
    setPage(value)
    heading.current?.focus({ preventScroll: true })
    heading.current?.scrollIntoView?.({ block: 'start' })
  }
  const key = (session: PlannedSession, index?: number) =>
    session.at + '-' + session.playerId + '-' + index
  return (
    <section
      className="min-w-0 space-y-2 rounded-lg"
      aria-label="Scheduled sessions"
    >
      <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
        <div>
          <h4
            tabIndex={-1}
            ref={heading}
            className="scroll-mt-28 text-sm font-bold text-primary-wh40k"
          >
            Sessions ({scheduleWindow === 'all' ? 'full plan' : scheduleWindow})
          </h4>
          <p
            role="status"
            aria-label="Session count"
            className="text-xs text-secondary-wh40k tabular-nums"
          >
            {filtered.length} of {sessions.length} sessions
          </p>
        </div>
        {players.length ? (
          <select
            aria-label="Show sessions for"
            value={selected}
            onChange={(event) => {
              setPage(0)
              onSelect(event.target.value)
            }}
            className={
              fieldClass +
              ' max-w-full flex-1 basis-40 @min-[30rem]/sessions:max-w-64'
            }
          >
            <option value="">All players</option>
            {players.map(([id, name]) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </select>
        ) : null}
      </div>
      {!visible.length ? (
        <p className="py-3 text-sm text-secondary-wh40k">
          {selected
            ? 'No sessions for this player in the selected window.'
            : 'No scheduled sessions to show.'}
        </p>
      ) : narrow ? (
        <ol start={page * size + 1} className="divide-y divide-(--card-border)">
          {visible.map((session, index) => (
            <li key={key(session, index)} className="py-2.5">
              <div className="mb-1.5 flex flex-wrap items-baseline justify-between gap-x-1.5">
                <strong className="min-w-0 text-sm text-primary-wh40k wrap-anywhere">
                  {display(session)}
                </strong>
                <time
                  className="text-xs text-secondary-wh40k tabular-nums"
                  dateTime={session.at}
                >
                  {at(session)}
                </time>
              </div>
              <div className="flex min-w-0 items-start justify-between gap-2">
                <Targets session={session} />
                <p className="shrink-0 text-right text-xs leading-relaxed text-secondary-wh40k tabular-nums">
                  <strong className="text-primary-wh40k">
                    {session.tokensSpent} spent
                  </strong>
                  <br />
                  {session.tokensHeld} held
                </p>
              </div>
            </li>
          ))}
        </ol>
      ) : (
        <DataTable
          rows={visible}
          columns={columns}
          rowKey={(session) => key(session, visible.indexOf(session))}
          empty={null}
          stickyHeader
          maxHeight="32rem"
          stickyFirstColumn={false}
        />
      )}
      {filtered.length > size ? (
        <nav
          className="flex items-center justify-between gap-2"
          aria-label="Schedule pages"
        >
          <button
            type="button"
            aria-label="Previous sessions"
            className={quietClass}
            disabled={page === 0}
            onClick={() => go(page - 1)}
          >
            <ChevronLeft size={16} aria-hidden="true" />
          </button>
          <p className="text-sm font-medium text-secondary-wh40k tabular-nums">
            {page * size + 1}–{page * size + visible.length} of{' '}
            {filtered.length}
          </p>
          <button
            type="button"
            aria-label="Next sessions"
            className={quietClass}
            disabled={(page + 1) * size >= filtered.length}
            onClick={() => go(page + 1)}
          >
            <ChevronRight size={16} aria-hidden="true" />
          </button>
        </nav>
      ) : null}
    </section>
  )
}

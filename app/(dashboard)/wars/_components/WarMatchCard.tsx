'use client'

import { useState, useEffect } from 'react'
import { ArrowRight, Map, Clock3 } from 'lucide-react'
import { Panel, Chip } from '@tacticus/ui-kit'
import Link from 'next/link'
import Image from 'next/image'
import { getHrefWithSeason } from '@/app/lib/utils/navigation'
import { extractWarNumbers } from '@/app/lib/war/timing/phase-calculator'
import {
  knownOpponent,
  scoreMargin,
  warSchedule,
  type WarMatch
} from './war-reports-model'

const numbers = new Intl.NumberFormat('en-US')
const deadline = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
  timeZone: 'UTC'
})
function until(ms: number) {
  const seconds = Math.max(0, Math.ceil(ms / 1000))
  const days = Math.floor(seconds / 86400)
  const hours = Math.floor(seconds / 3600) % 24
  const minutes = Math.floor(seconds / 60) % 60
  return days > 0
    ? days + 'd ' + hours + 'h ' + minutes + 'm'
    : hours +
        'h ' +
        minutes +
        'm ' +
        String(seconds % 60).padStart(2, '0') +
        's'
}

function Score({ match }: { match: WarMatch }) {
  const a = match.guild_score
  const b = match.opponent_score
  const margin = scoreMargin(match)
  const share =
    a !== null && b !== null && a + b > 0 ? (100 * a) / (a + b) : null
  return (
    <div className="space-y-1.5 text-primary-wh40k">
      <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,auto)_minmax(0,1fr)] items-center wrap-anywhere gap-2 text-xs font-medium tabular-nums">
        <div>
          <span className="block font-mono text-micro font-semibold uppercase tracking-[0.08em] text-secondary-wh40k">
            Your guild
          </span>
          <span className="mt-0.5 block font-mono text-xl font-bold tracking-tight sm:text-2xl">
            {a == null ? '—' : numbers.format(a)}
          </span>
        </div>
        <span className="max-w-24 text-center text-xs font-semibold text-balance sm:max-w-32 sm:text-sm">
          {margin === null
            ? 'Score pending'
            : margin === 0
              ? 'Tied'
              : (margin > 0 ? 'Ahead by ' : 'Behind by ') +
                numbers.format(Math.abs(margin))}
        </span>
        <div className="text-right">
          <span className="block font-mono text-micro font-semibold uppercase tracking-[0.08em] text-secondary-wh40k">
            Opponent
          </span>
          <span className="mt-0.5 block font-mono text-xl font-bold tracking-tight sm:text-2xl">
            {b == null ? '—' : numbers.format(b)}
          </span>
        </div>
      </div>
      {share !== null && (
        <div
          aria-hidden="true"
          className="relative flex h-2 overflow-hidden rounded-full bg-(--card-border)"
        >
          <div style={{ width: share + '%' }} className="bg-(--accent)" />
          <div className="flex-1 bg-(--warning)" />
          <div className="absolute inset-y-0 left-1/2 w-0.5 bg-(--dropdown-bg-solid)" />
        </div>
      )}
    </div>
  )
}

export function WarMatchCard({
  match,
  latest,
  season
}: {
  match?: WarMatch
  latest?: WarMatch
  season: string | null
}) {
  const [now, tick] = useState<number | null>(null)
  useEffect(() => {
    const update = () => tick(Date.now())
    update()
    if (!match && !latest) return undefined
    const timer = window.setInterval(update, 1000)
    return () => window.clearInterval(timer)
  }, [match, latest])
  const phase = now !== null ? warSchedule(match, latest, now) : null
  const { seasonNumber, warNumber } = match
    ? extractWarNumbers(match)
    : (phase ?? {})
  const date = phase?.nextEventTime
  const status =
    phase?.phase === 'active'
      ? 'Attacks open'
      : phase?.phase === 'prep'
        ? match
          ? 'Preparation'
          : 'Estimated prep'
        : phase
          ? 'Upcoming'
          : match
            ? now === null
              ? 'Checking schedule'
              : match.war_end_date || match.war_start_date
                ? 'Awaiting result'
                : 'Schedule pending'
            : 'No current match'
  const title = match
    ? knownOpponent(match)
      ? match.opponent_guild_name
      : 'Opponent pending'
    : phase
      ? 'Next war'
      : 'Waiting for a match'
  const base = match ? '/wars/' + encodeURIComponent(match.war_id) : ''
  const context = [
    seasonNumber ? 'Season ' + seasonNumber : '',
    warNumber ? 'War ' + warNumber : '',
    match?.battlefield_level != null ? 'Level ' + match.battlefield_level : ''
  ]
    .filter(Boolean)
    .join(' · ')
  return (
    <Panel
      as="article"
      flush
      className="flex flex-col justify-between bg-linear-to-br from-[color-mix(in_srgb,var(--accent)_8%,transparent)] to-transparent text-primary-wh40k"
    >
      <div className="relative flex min-h-24 items-center justify-between gap-1 px-(--kit-pad) py-2 sm:min-h-28">
        <div className="min-w-0 flex-1 space-y-1">
          <Chip tone={phase?.phase === 'active' ? 'good' : 'neutral'}>
            {status}
          </Chip>
          <h2 className="text-xl font-bold leading-tight tracking-tight wrap-anywhere sm:text-2xl">
            {title}
          </h2>
          {context && (
            <p className="text-xs font-medium text-secondary-wh40k">
              {context}
            </p>
          )}
        </div>
        <div
          aria-hidden="true"
          className="relative w-[30%] max-w-40 self-stretch"
        >
          <div className="pointer-events-none absolute -inset-y-3 -right-3 left-0 bg-radial from-[color-mix(in_srgb,var(--accent)_22%,transparent)] via-transparent to-transparent" />
          <Image
            src="/images/game-assets/guild-war/zones/hq.png"
            alt=""
            width={144}
            height={144}
            unoptimized
            className="absolute right-0 bottom-0 h-full w-full -translate-y-1 scale-115 object-contain object-center drop-shadow-md"
          />
        </div>
      </div>
      {date && now !== null && phase ? (
        <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5 border-y border-(--card-border) bg-(--card-bg) px-(--kit-pad) py-1.5 text-xs">
          <span className="inline-flex flex-wrap items-center gap-1 text-secondary-wh40k">
            <Clock3 className="size-3.5" aria-hidden="true" />
            {phase.isEstimated ? 'Est. ' : ''}
            {phase.phase === 'active'
              ? 'Ends'
              : phase.phase === 'prep'
                ? 'Attacks begin'
                : 'Prep starts'}{' '}
            <time dateTime={date.toISOString()}>
              {deadline.format(date)} UTC
            </time>
          </span>
          <span role="timer" className="font-semibold tabular-nums">
            {until(date.getTime() - now)}
          </span>
        </div>
      ) : (
        !match && (
          <p className="px-(--kit-pad) pb-(--kit-pad) text-sm text-secondary-wh40k">
            {latest
              ? 'The next matchup will appear after sync.'
              : 'When your guild starts tracking wars, your first match will appear here.'}
          </p>
        )
      )}
      {match && (
        <div className="space-y-3 p-(--kit-pad)">
          {(!phase || phase.phase === 'active') && now !== null && (
            <Score match={match} />
          )}
          <div className="flex flex-wrap items-center gap-2 text-sm font-semibold">
            <Link
              href={getHrefWithSeason(base, season)}
              className="no-transition inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-lg bg-linear-to-r/srgb from-(--cta-from) to-(--cta-to) px-2 text-on-cta-wh40k hover:filter-none"
            >
              Open report <ArrowRight className="size-4" aria-hidden="true" />
            </Link>
            <Link
              href={getHrefWithSeason(base + '/board', season)}
              className="inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-lg border border-(--card-border) bg-(--card-bg) px-2 hover:bg-(--hover-bg)"
            >
              <Map className="size-4" aria-hidden="true" /> View board
            </Link>
          </div>
        </div>
      )}
    </Panel>
  )
}

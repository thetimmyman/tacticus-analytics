'use client'

import { useEffect, useId, useState } from 'react'
import { Avatar, Chip, Panel } from '@tacticus/ui-kit'
import { Swords } from 'lucide-react'
import type { WarInfo } from '../_types'
import { resolveWarWindow } from '@/app/lib/war/timing/phase-calculator'

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

// Not a guild_code UUID, '???'/'opp' placeholders, or id-length strings.
const isRealGuildTag = (tag?: string | null): tag is string =>
  !!tag &&
  tag !== '???' &&
  tag.toLowerCase() !== 'opp' &&
  tag.length <= 12 &&
  !UUID_RE.test(tag)

const number = new Intl.NumberFormat('en-US')
const date = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
  year: 'numeric',
  timeZone: 'UTC'
})
const time = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
  timeZone: 'UTC'
})
function stamp(raw: string | null | undefined) {
  if (!raw) return null
  const parsed = Date.parse(raw)
  return Number.isFinite(parsed) ? date.format(parsed) : null
}

type Outcome = 'ahead' | 'even' | 'behind'
function margin(war: WarInfo) {
  if (war.guild.score === null || war.opponent.score === null) return null
  return war.guild.score - war.opponent.score
}
export function getWarOutcomeTone(war: WarInfo): Outcome {
  if (war.result === 'win') return 'ahead'
  if (war.result === 'loss') return 'behind'
  if (
    war.result === 'draw' ||
    war.status === 'scheduled' ||
    war.status === 'cancelled'
  )
    return 'even'
  const diff = margin(war)
  return diff === null || diff === 0 ? 'even' : diff > 0 ? 'ahead' : 'behind'
}

function timing(war: WarInfo, now: number | null) {
  const start = stamp(war.startTime)
  const end = stamp(war.endTime)
  const dates =
    start && end
      ? start + ' – ' + end
      : start
        ? 'Start · ' + start
        : end
          ? 'End · ' + end
          : ''
  if (war.status === 'cancelled') return { label: 'Cancelled', detail: dates }
  if (war.status === 'completed' || war.result)
    return { label: 'Completed', detail: dates }
  if (war.status === 'scheduled') return { label: 'Scheduled', detail: dates }
  const period = resolveWarWindow({
    war_start_date: war.startTime,
    war_end_date: war.endTime ?? null,
    war_season: war.warSeason ?? null
  })
  if (now === null || !period) return { label: 'In progress', detail: dates }
  const prefix = period.isEstimated ? 'Est. ' : ''
  if (now < period.prepStartMs)
    return {
      label: 'Scheduled',
      detail: prefix + 'Prep starts ' + time.format(period.prepStartMs) + ' UTC'
    }
  if (now < period.activeStartMs)
    return {
      label: 'Preparation',
      detail:
        prefix + 'Attacks begin ' + time.format(period.activeStartMs) + ' UTC'
    }
  if (now >= period.endMs) return { label: 'Awaiting result', detail: dates }
  return {
    label: 'Attacks open',
    detail: prefix + 'Ends ' + time.format(period.endMs) + ' UTC'
  }
}

function Guild({
  side,
  opponent = false,
  showScore
}: {
  side: WarInfo['opponent']
  opponent?: boolean
  showScore: boolean
}) {
  const known =
    side.guildName.trim() &&
    side.guildName.trim().toLowerCase() !== 'unknown opponent'
  const name = known ? side.guildName : 'Opponent pending'
  return (
    <div
      className={
        'flex min-w-0 items-center gap-2 sm:gap-3 ' +
        (opponent
          ? 'sm:flex-row-reverse sm:text-right'
          : 'sm:flex-row sm:text-left')
      }
    >
      <div
        aria-hidden="true"
        className={
          'shrink-0 rounded-full ring-2 ring-offset-2 ring-offset-(--card-bg) ' +
          (opponent ? 'ring-(--warning)' : 'ring-(--accent)')
        }
      >
        <Avatar
          displayName={known ? name : '?'}
          guildCode={side.guildTag}
          avatarUrl={side.logoUrl}
          size="sm"
          className="sm:size-11 sm:text-sm"
        />
      </div>
      <div className="grid min-w-0 flex-1 grid-cols-[minmax(0,1fr)_auto] items-center gap-x-1 sm:grid-cols-1">
        <div className="font-mono text-micro font-semibold uppercase tracking-[0.08em] text-secondary-wh40k">
          {opponent ? 'Opponent' : 'Your guild'}
          {known &&
            isRealGuildTag(side.guildTag) &&
            side.guildTag !== side.guildName && (
              <span className="hidden md:inline"> · {side.guildTag}</span>
            )}
        </div>
        <p className="font-semibold text-balance wrap-anywhere text-sm sm:text-base">
          {name}
        </p>
        {showScore && (
          <p className="col-start-2 row-span-2 row-start-1 font-mono text-xl font-bold tracking-tight tabular-nums wrap-anywhere sm:col-start-auto sm:row-span-1 sm:row-start-auto sm:mt-1 sm:text-3xl">
            {side.score === null ? '—' : number.format(side.score)}
          </p>
        )}
      </div>
    </div>
  )
}

export default function WarHeader({ war }: { war: WarInfo }) {
  const hex = useId()
  const [now, tick] = useState<number | null>(null)
  useEffect(() => {
    tick(Date.now())
    if (war.status !== 'in_progress' || war.result) return undefined
    const interval = window.setInterval(() => tick(Date.now()), 15000)
    return () => window.clearInterval(interval)
  }, [war.warId, war.result, war.status])
  const phase = timing(war, now)
  const showScore = !['Scheduled', 'Preparation', 'Cancelled'].includes(
    phase.label
  )
  const diff = margin(war)
  const result = war.result
  const tone =
    showScore &&
    phase.label !== 'Awaiting result' &&
    (war.result || war.status !== 'completed')
      ? getWarOutcomeTone(war)
      : 'even'
  const score = war.guild.score ?? 0
  const total = score + (war.opponent.score ?? 0)
  const title = [
    'Guild War',
    war.warSeason != null ? 'Season ' + war.warSeason : '',
    war.battlefieldLevel != null ? 'Level ' + war.battlefieldLevel : ''
  ]
    .filter(Boolean)
    .join(' · ')
  function outcome() {
    if (war.status === 'cancelled') return 'No active outcome'
    if (!showScore) return 'Match scheduled'
    if (result)
      return result === 'win'
        ? 'Victory'
        : result === 'loss'
          ? 'Defeat'
          : 'Draw'
    if (phase.label === 'Awaiting result' || war.status === 'completed')
      return 'Result pending'
    if (diff === null) return 'Score pending'
    return diff === 0
      ? 'Tied'
      : (diff > 0 ? 'Leading by ' : 'Behind by ') +
          number.format(Math.abs(diff))
  }
  return (
    <Panel
      data-war-outcome={tone}
      className="relative isolate bg-linear-to-r from-[color-mix(in_srgb,var(--accent)_8%,transparent)] via-transparent to-[color-mix(in_srgb,var(--warning)_7%,transparent)] text-primary-wh40k"
    >
      <svg
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 -z-10 size-full text-secondary-wh40k opacity-10"
        style={{
          maskImage:
            'radial-gradient(ellipse 45% 115% at 53% 50%, black 5%, transparent)'
        }}
      >
        <defs>
          <pattern
            id={hex}
            width="60"
            height="34.64"
            patternUnits="userSpaceOnUse"
          >
            <path
              d="M0 0h10l10 17.32L10 34.64H0 M20 17.32h20L50 0h10 M40 17.32l10 17.32h10"
              stroke="currentColor"
              fill="none"
            />
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill={'url(#' + hex + ')'} />
      </svg>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-sm font-semibold sm:text-base">{title}</h1>
        <div className="flex flex-wrap items-center gap-2 text-xs text-secondary-wh40k">
          <Chip tone={phase.label === 'Attacks open' ? 'good' : 'neutral'}>
            {phase.label}
          </Chip>
          {phase.detail && <span>{phase.detail}</span>}
        </div>
      </div>
      <div className="mt-2 grid grid-cols-1 items-center gap-3 pb-3 text-left sm:grid-cols-[minmax(0,1fr)_minmax(4rem,auto)_minmax(0,1fr)] sm:text-center">
        <Guild side={war.guild} showScore={showScore} />
        <div className="order-first flex flex-wrap items-center gap-1.5 text-xs font-medium text-secondary-wh40k sm:order-none sm:max-w-40 sm:flex-col">
          <Swords aria-hidden="true" className="size-4 sm:size-5" />
          {showScore && (
            <span className="font-mono text-micro font-semibold uppercase tracking-[0.08em]">
              Official score
            </span>
          )}
          <Chip
            className="max-w-full text-xs text-center whitespace-normal"
            tone={
              tone === 'ahead' ? 'good' : tone === 'behind' ? 'bad' : 'neutral'
            }
          >
            {outcome()}
          </Chip>
        </div>
        <Guild side={war.opponent} opponent showScore={showScore} />
      </div>
      {showScore && total > 0 && diff !== null && (
        <div
          className="relative flex h-2 overflow-hidden rounded-full"
          aria-hidden="true"
        >
          <div
            className="bg-(--accent)"
            style={{ width: (score / total) * 100 + '%' }}
          />
          <div className="flex-1 bg-(--warning)" />
          <span className="absolute inset-y-0 left-1/2 w-0.5 bg-(--dropdown-bg-solid)" />
        </div>
      )}
    </Panel>
  )
}

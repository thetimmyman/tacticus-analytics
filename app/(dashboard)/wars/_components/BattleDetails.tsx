'use client'

import { useId } from 'react'
import { Chip } from '@tacticus/ui-kit'
import { ModalShell } from '@/app/components/ui/ModalShell'
import { zoneDisplayName } from '@/app/lib/war/war-naming'
import type { RecentAttempt } from '../_types'
import { WarZoneIcon } from './WarZoneIcon'
import { countDefeatedUnits } from './war-shared'
import { BattleLineups } from './BattleLineups'

const stats = new Intl.NumberFormat('en-US')
export const battleNumber = (value: number | null) =>
  value == null ? '—' : stats.format(value)
const stamp = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
  timeZone: 'UTC'
})
const historyStamp = new Intl.DateTimeFormat('en-US', {
  year: 'numeric',
  month: 'short',
  day: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
  timeZone: 'UTC'
})
export function BattleTime({
  time,
  history = false
}: {
  time: string
  history?: boolean
}) {
  const instant = Date.parse(time)
  return Number.isFinite(instant) ? (
    <time
      dateTime={time}
      title={new Date(instant).toISOString()}
      className="tabular-nums"
    >
      {(history ? historyStamp : stamp).format(instant)} UTC
    </time>
  ) : (
    <>Time unavailable</>
  )
}
export function BattleOutcome({ battle: b }: { battle: RecentAttempt }) {
  if (b.isFailed === null) return <Chip>Unconfirmed</Chip>
  if (b.isFailed) return <Chip tone="bad">Failed</Chip>
  if (b.isPerfect) return <Chip tone="good">Perfect</Chip>
  return <Chip tone="accent">Hit</Chip>
}
export function BattleDetails({
  battle: b,
  onClose
}: {
  battle: RecentAttempt
  onClose: () => void
}) {
  const title = useId()
  return (
    <ModalShell onClose={onClose} titleId={title} closeLabel="Close battle">
      <div className="flex items-center gap-2">
        <WarZoneIcon zoneType={b.zoneType} />
        <div className="min-w-0">
          <h2 id={title} className="text-lg font-semibold wrap-anywhere">
            {zoneDisplayName(b.zoneType)}
          </h2>
          <p className="text-xs text-secondary-wh40k">
            <BattleTime time={b.time} />
          </p>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <BattleOutcome battle={b} />
        <span className="font-semibold">
          {b.isGuildMember ? 'Our attack' : 'Opponent attack'}
        </span>
        <span className="ml-auto text-lg font-bold tabular-nums">
          {b.score == null
            ? 'Score unavailable'
            : battleNumber(b.score) + ' pts'}
        </span>
      </div>
      <dl className="grid grid-cols-3 rounded-lg bg-(--bg-secondary) p-2 text-center text-sm">
        {[
          ['Kills', battleNumber(b.kills)],
          ['Deaths', battleNumber(countDefeatedUnits(b.attackerUnits))],
          ['Debuff', battleNumber(b.buffLevel)]
        ].map(([name, value]) => (
          <div key={name}>
            <dt className="text-xs text-secondary-wh40k">{name}</dt>
            <dd className="font-semibold tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>
      <BattleLineups
        attacker={b.attacker}
        defender={b.defender}
        attackerUnits={b.attackerUnits}
        defenderUnits={b.defenderUnits}
        cleared={b.isFailed === false}
      />
      <button
        type="button"
        className="min-h-11 w-full rounded-lg border border-(--card-border) text-sm font-semibold hover:bg-(--hover-bg)"
        onClick={onClose}
      >
        Done
      </button>
    </ModalShell>
  )
}

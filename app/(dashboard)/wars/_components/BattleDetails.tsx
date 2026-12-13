'use client'

import { useId } from 'react'
import { Chip } from '@tacticus/ui-kit'
import { ModalShell } from '@/app/components/ui/ModalShell'
import { zoneDisplayName } from '@/app/lib/war/war-naming'
import type { RecentAttempt, Unit } from '../_types'
import { WarZoneIcon } from './WarZoneIcon'
import {
  lineupEntries,
  anyUnitHasHpAfter,
  isUnitDefeatedByHp,
  UnitPortrait,
  countDefeatedUnits
} from './war-shared'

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
export function BattleTime({ time }: { time: string }) {
  const instant = Date.parse(time)
  return Number.isFinite(instant) ? (
    <time
      dateTime={time}
      title={new Date(instant).toISOString()}
      className="tabular-nums"
    >
      {stamp.format(instant)} UTC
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
function Squad({
  title,
  person,
  units,
  defeated = false
}: {
  title: string
  person: RecentAttempt['attacker']
  units: Unit[]
  defeated?: boolean
}) {
  const anyHp = anyUnitHasHpAfter(units)
  return (
    <section className="min-w-0">
      <h3 className="text-xs font-semibold text-secondary-wh40k">{title}</h3>
      <p className="mt-1 font-semibold wrap-anywhere">{person.name}</p>
      <p className="text-sm text-secondary-wh40k wrap-anywhere">
        {person.guildTag}
      </p>
      {units.length > 0 ? (
        <ul className="mt-2 divide-y divide-(--card-border) border-y border-(--card-border)">
          {lineupEntries(units).map(({ unit, key }) => {
            const down = defeated || isUnitDefeatedByHp(unit, anyHp)
            const hp = down
              ? 'Defeated'
              : unit.remainingHp == null
                ? 'HP unavailable'
                : battleNumber(unit.remainingHp) +
                  (unit.startingHp != null
                    ? ' / ' + battleNumber(unit.startingHp)
                    : '') +
                  ' HP left'
            return (
              <li key={key} className="flex min-h-14 items-center gap-2 py-1.5">
                <div aria-hidden="true" className="shrink-0 pb-1">
                  <UnitPortrait unit={unit} isDefeated={down} size="sm" />
                </div>
                <span className="min-w-0 wrap-anywhere text-sm">
                  <span className="block font-semibold">{unit.name}</span>
                  <span className="text-xs text-secondary-wh40k tabular-nums">
                    {hp}
                  </span>
                </span>
              </li>
            )
          })}
        </ul>
      ) : (
        <p className="mt-2 text-sm text-secondary-wh40k">Lineup unavailable.</p>
      )}
    </section>
  )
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
      <div className="grid grid-cols-1 gap-3 min-[365px]:grid-cols-2 sm:gap-5">
        <Squad title="Attacker" person={b.attacker} units={b.attackerUnits} />
        <Squad
          title="Defender"
          person={b.defender}
          units={b.defenderUnits}
          defeated={b.isFailed === false}
        />
      </div>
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

'use client'

import { useMemo, useState } from 'react'
import { ChevronRight } from 'lucide-react'
import { DataTable, type DataTableColumn } from '@tacticus/ui-kit'
import type { RecentAttempt, Unit } from '../_types'
import { useHeroCatalog } from '@/app/lib/catalogs/heroes'
import { resolveHeroPortrait } from '@/app/lib/catalogs/hero-portrait-resolver'
import { zoneDisplayName } from '@/app/lib/war/war-naming'
import { countDefeatedUnits, UnitRow } from './war-shared'
import { WarZoneIcon } from './WarZoneIcon'
import {
  BattleDetails,
  BattleOutcome,
  BattleTime,
  battleNumber
} from './BattleDetails'

function Team({ units, down = false }: { units: Unit[]; down?: boolean }) {
  return units.length ? (
    <div className="shrink-0 pb-2 text-primary-wh40k">
      <UnitRow size="sm" units={units.slice(0, 5)} allDefeated={down} />
    </div>
  ) : (
    <span className="text-xs text-secondary-wh40k">Lineup unavailable</span>
  )
}

function Player({ person }: { person: RecentAttempt['attacker'] }) {
  return (
    <div className="min-w-0 font-medium wrap-anywhere text-primary-wh40k">
      <span>{person.name}</span>
      <p className="text-xs font-normal wrap-anywhere text-secondary-wh40k">
        {person.guildTag}
      </p>
    </div>
  )
}
function Zone({ type }: { type: string }) {
  return (
    <span className="flex min-w-0 items-center gap-1.5 text-sm font-medium text-primary-wh40k">
      <WarZoneIcon zoneType={type} />
      <span className="wrap-anywhere">{zoneDisplayName(type)}</span>
    </span>
  )
}
function Score({
  battle: b,
  onOpen
}: {
  battle: RecentAttempt
  onOpen: () => void
}) {
  return (
    <button
      type="button"
      aria-haspopup="dialog"
      onClick={onOpen}
      className="inline-flex min-h-11 min-w-11 items-center justify-end gap-1 rounded-lg px-1.5 text-primary-wh40k hover:bg-(--hover-bg)"
    >
      <span className="sr-only">Battle details for {b.attacker.name} · </span>
      <span className="flex flex-col items-end gap-1">
        <BattleOutcome battle={b} />
        <span className="font-semibold tabular-nums">
          {battleNumber(b.score)}
        </span>
      </span>
      <ChevronRight aria-hidden="true" className="size-4" />
    </button>
  )
}
function Card({
  battle: b,
  onOpen
}: {
  battle: RecentAttempt
  onOpen: () => void
}) {
  const lost = countDefeatedUnits(b.attackerUnits)
  return (
    <div className="space-y-2 text-sm text-primary-wh40k">
      <div className="flex flex-wrap items-center justify-between gap-x-2">
        <span className="text-xs font-semibold">
          {b.isGuildMember ? 'Our attack' : 'Opponent attack'}
        </span>
        <span className="text-xs text-secondary-wh40k">
          <BattleTime time={b.time} />
        </span>
      </div>
      <div className="relative flex items-center justify-between gap-2 border-y [&_button]:after:absolute [&_button]:after:inset-0 border-(--card-border) py-1.5">
        <Zone type={b.zoneType} />
        <Score battle={b} onOpen={onOpen} />
      </div>
      <div className="space-y-2">
        {(['attacker', 'defender'] as const).map((key) => (
          <div
            key={key}
            className="flex min-w-0 flex-wrap items-center justify-between gap-2"
          >
            <div className="min-w-0 flex-1 basis-28">
              <div className="text-xs font-semibold text-secondary-wh40k">
                {key === 'attacker' ? 'Attacker' : 'Defender'}
              </div>
              <Player person={b[key]} />
            </div>
            <Team
              units={key === 'attacker' ? b.attackerUnits : b.defenderUnits}
              down={key === 'defender' && b.isFailed === false}
            />
          </div>
        ))}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-(--card-border) pt-2 text-xs text-secondary-wh40k tabular-nums">
        <span>
          Kills{' '}
          <strong className="text-primary-wh40k">
            {battleNumber(b.kills)}
          </strong>
        </span>
        <span>
          Deaths{' '}
          <strong className="text-primary-wh40k">{battleNumber(lost)}</strong>
        </span>
        <span>
          Debuff{' '}
          <strong className="text-primary-wh40k">
            {battleNumber(b.buffLevel)}
          </strong>
        </span>
      </div>
    </div>
  )
}
export default function ActivityTable({
  rows,
  label = 'Recorded battles'
}: {
  rows: RecentAttempt[]
  label?: string
}) {
  const { data: catalog } = useHeroCatalog()
  const [selected, open] = useState<RecentAttempt | null>(null)
  const entries = useMemo(() => {
    if (!catalog) return rows
    const enrich = (unit: Unit) => {
      const hero = resolveHeroPortrait(unit.id, catalog)
      return hero.hero
        ? {
            ...unit,
            name: hero.displayName,
            portraitUrl: hero.portraitUrl || unit.portraitUrl
          }
        : unit
    }
    return rows.map((row) => ({
      ...row,
      attackerUnits: row.attackerUnits.map(enrich),
      defenderUnits: row.defenderUnits.map(enrich)
    }))
  }, [catalog, rows])
  const columns: DataTableColumn<RecentAttempt>[] = [
    {
      key: 'attacker',
      header: 'Attacker',
      className: 'min-w-[7.5rem]',
      sortable: false,
      render: (b) => <Player person={b.attacker} />
    },
    {
      key: 'defender',
      header: 'Defender',
      className: 'min-w-[7.5rem]',
      sortable: false,
      render: (b) => <Player person={b.defender} />
    },
    {
      key: 'score',
      header: 'Score',
      sortable: false,
      align: 'right',
      render: (b) => <Score battle={b} onOpen={() => open(b)} />
    },
    {
      key: 'zone',
      header: 'Zone',
      sortable: false,
      className: 'min-w-40',
      render: (b) => <Zone type={b.zoneType} />
    },
    {
      key: 'attackTeam',
      header: 'Attack Team',
      sortable: false,
      render: (b) => <Team units={b.attackerUnits} />
    },
    {
      key: 'defenderTeam',
      header: 'Defender Team',
      sortable: false,
      render: (b) => (
        <Team units={b.defenderUnits} down={b.isFailed === false} />
      )
    },
    {
      key: 'kills',
      header: 'Kills',
      align: 'center',
      sortable: false,
      render: (b) => battleNumber(b.kills)
    },
    {
      key: 'deaths',
      header: 'Deaths',
      align: 'center',
      sortable: false,
      render: (b) => battleNumber(countDefeatedUnits(b.attackerUnits))
    },
    {
      key: 'buff',
      header: 'Debuff',
      sortable: false,
      align: 'center',
      render: (b) => battleNumber(b.buffLevel)
    },
    {
      key: 'time',
      header: 'Time',
      sortable: false,
      className: 'min-w-24 text-xs',
      render: (b) => <BattleTime time={b.time} />
    }
  ]
  return (
    <>
      <DataTable
        aria-label={label}
        stickyFirstColumn
        density="compact"
        mobileCard={(b) => <Card battle={b} onOpen={() => open(b)} />}
        rows={entries}
        columns={columns}
        rowKey={(b) => b.id}
        empty={<span className="sr-only">No recent war attempts.</span>}
      />
      {selected && (
        <BattleDetails battle={selected} onClose={() => open(null)} />
      )}
    </>
  )
}

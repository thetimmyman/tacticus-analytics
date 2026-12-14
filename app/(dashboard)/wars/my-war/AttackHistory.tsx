'use client'

import { useId } from 'react'
import Link from 'next/link'
import { ChevronRight } from 'lucide-react'
import { Chip, DataTable, type DataTableColumn } from '@tacticus/ui-kit'
import type { MyAttack, MyAttackOutcome } from '@/app/lib/war/my-attacks'
import { zoneDisplayName } from '@/app/lib/war/war-naming'
import { ModalShell } from '@/app/components/ui/ModalShell'
import { WarZoneIcon } from '../_components/WarZoneIcon'
import { BattleLineups, LineupStrip } from '../_components/BattleLineups'
import { BattleTime, battleNumber } from '../_components/BattleDetails'

function Result({ outcome }: { outcome: MyAttackOutcome }) {
  if (outcome === 'win') return <Chip tone="good">Win</Chip>
  if (outcome === 'loss') return <Chip tone="bad">Loss</Chip>
  return <Chip>Not recorded</Chip>
}

const warHref = (attack: MyAttack) =>
  '/wars/' + encodeURIComponent(attack.warId)
function Opponent({ attack }: { attack: MyAttack }) {
  return (
    <div className="min-w-0">
      <Link
        prefetch={false}
        href={warHref(attack)}
        className="inline-flex min-h-11 min-w-11 items-center font-semibold wrap-anywhere text-primary-wh40k underline decoration-(--text-tertiary) underline-offset-4 hover:decoration-current"
      >
        {attack.opponentGuildName
          ? 'vs ' + attack.opponentGuildName
          : 'Opponent not recorded'}
      </Link>
      <div className="text-xs text-secondary-wh40k">
        <BattleTime history time={attack.time ?? ''} />
      </div>
    </div>
  )
}

function Zone({ attack }: { attack: MyAttack }) {
  return (
    <div className="flex min-w-0 items-center gap-2 text-sm text-primary-wh40k">
      {attack.zoneType && <WarZoneIcon zoneType={attack.zoneType} />}
      <div className="min-w-0 wrap-anywhere">
        <span className="block font-medium">
          {attack.zoneType
            ? zoneDisplayName(attack.zoneType)
            : 'Zone unavailable'}
        </span>
        <span className="text-xs text-secondary-wh40k">
          {attack.defenderName
            ? 'vs ' + attack.defenderName
            : 'Defender unavailable'}
        </span>
      </div>
    </div>
  )
}
function DetailsAction({
  attack,
  onOpen
}: {
  attack: MyAttack
  onOpen: () => void
}) {
  return (
    <button
      type="button"
      data-attack-inspect=""
      aria-haspopup="dialog"
      className="inline-flex min-h-11 min-w-11 items-center justify-end gap-1 rounded-lg px-1.5 text-primary-wh40k hover:bg-(--hover-bg)"
      onClick={onOpen}
    >
      <span className="sr-only">
        Attack details
        {attack.defenderName ? ' against ' + attack.defenderName : ''} ·{' '}
      </span>
      <span className="flex flex-col items-end gap-1">
        <Result outcome={attack.outcome} />
        <span className="font-semibold tabular-nums">
          {battleNumber(attack.score)}
          <span className="sr-only"> points</span>
        </span>
      </span>
      <ChevronRight aria-hidden="true" className="size-4" />
    </button>
  )
}

export function InspectAttack({
  attack,
  onClose
}: {
  attack: MyAttack
  onClose: () => void
}) {
  const id = useId()
  return (
    <ModalShell onClose={onClose} titleId={id} closeLabel="Close attack">
      <div className="flex items-center gap-2">
        {attack.zoneType && <WarZoneIcon zoneType={attack.zoneType} />}
        <div className="min-w-0">
          <h2 className="text-lg font-semibold wrap-anywhere" id={id}>
            {attack.zoneType
              ? zoneDisplayName(attack.zoneType)
              : 'Attack details'}
          </h2>
          <div className="text-xs text-secondary-wh40k">
            <BattleTime history time={attack.time ?? ''} />
          </div>
        </div>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Result outcome={attack.outcome} />
        <span className="font-bold tabular-nums">
          {attack.score == null
            ? 'Score unavailable'
            : battleNumber(attack.score) + ' pts'}
        </span>
      </div>
      <BattleLineups
        attacker={{ name: 'You', guildTag: 'Your team' }}
        defender={{
          name: attack.defenderName || 'Unknown',
          guildTag: attack.opponentGuildName || 'Unknown guild'
        }}
        attackerUnits={attack.attackerUnits}
        defenderUnits={attack.defenderUnits}
        cleared={attack.outcome === 'win'}
      />
      <div className="flex flex-wrap items-center justify-end gap-2 text-sm">
        <Link
          prefetch={false}
          href={warHref(attack)}
          className="inline-flex min-h-11 items-center px-2 font-medium text-primary-wh40k underline underline-offset-4"
        >
          Open war report
        </Link>
        <button
          type="button"
          onClick={onClose}
          className="min-h-11 rounded-lg border border-(--card-border) px-5 font-semibold hover:bg-(--hover-bg)"
        >
          Done
        </button>
      </div>
    </ModalShell>
  )
}

export function AttackHistory({
  rows,
  onInspect
}: {
  rows: MyAttack[]
  onInspect: (row: MyAttack) => void
}) {
  const details = (row: MyAttack) => (
    <DetailsAction attack={row} onOpen={() => onInspect(row)} />
  )
  const columns: DataTableColumn<MyAttack>[] = [
    {
      key: 'war',
      header: 'War · UTC',
      className: 'min-w-40 max-w-72',
      sortable: false,
      render: (attack) => <Opponent attack={attack} />
    },
    {
      key: 'score',
      header: 'Result · pts',
      className: 'min-w-28',
      align: 'right',
      sortable: false,
      render: details
    },
    {
      key: 'zone',
      header: 'Zone · defender',
      className: 'min-w-44',
      sortable: false,
      render: (attack) => <Zone attack={attack} />
    },
    {
      key: 'yourTeam',
      header: 'Your team',
      sortable: false,
      render: (attack) => <LineupStrip units={attack.attackerUnits} />
    },
    {
      key: 'defense',
      header: 'Defense',
      sortable: false,
      render: (attack) => (
        <LineupStrip
          units={attack.defenderUnits}
          down={attack.outcome === 'win'}
        />
      )
    }
  ]
  return (
    <DataTable
      aria-label="Your attacks, newest first"
      stickyFirstColumn
      density="compact"
      rows={rows}
      columns={columns}
      rowKey={(row) => row.id}
      mobileCard={(attack) => (
        <div className="space-y-2 text-sm text-primary-wh40k">
          <div className="flex items-start justify-between gap-2">
            <Opponent attack={attack} />
            {details(attack)}
          </div>
          <div className="border-y border-(--card-border) py-1.5">
            <Zone attack={attack} />
          </div>
          <div className="space-y-1 text-xs font-semibold text-secondary-wh40k">
            <div className="flex flex-wrap items-center justify-between gap-x-1 gap-y-1">
              <span>Your team</span>
              <LineupStrip units={attack.attackerUnits} />
            </div>
            <div className="flex flex-wrap items-center justify-between gap-x-1 gap-y-1">
              <span>Defense</span>
              <LineupStrip
                units={attack.defenderUnits}
                down={attack.outcome === 'win'}
              />
            </div>
          </div>
        </div>
      )}
    />
  )
}

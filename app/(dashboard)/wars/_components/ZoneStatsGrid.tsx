'use client'

import { useId, useState } from 'react'
import Image from 'next/image'
import { ZoomIn } from 'lucide-react'
import { Chip, Panel } from '@tacticus/ui-kit'
import { ModalShell } from '@/app/components/ui/ModalShell'
import { BarMeter } from '@/app/components/ui/BarMeter'
import { zoneDisplayName } from '@/app/lib/war/war-naming'
import type { MapStats, ZoneCell } from '../_types'
import { getZoneImageUrl } from '../_utils/zone-images'
import { WarZoneIcon } from './WarZoneIcon'

const format = new Intl.NumberFormat('en-US', { maximumFractionDigits: 1 })
function ZoneRate({
  zone,
  defense = false
}: {
  zone: ZoneCell | MapStats
  defense?: boolean
}) {
  const count = defense ? zone.defense.defends : zone.offense.attacks
  const pct = defense ? zone.defense.holdRate : zone.offense.winRate
  const average = defense
    ? 'avgConceded' in zone.defense
      ? zone.defense.avgConceded
      : zone.defense.avgScoreConceded
    : zone.offense.avgScore
  const positive =
    'id' in zone ? null : defense ? zone.defense.holds : zone.offense.wins
  const rate = defense ? 'held' : 'captured'
  return (
    <div className="min-w-0 space-y-1">
      <h4 className="text-xs font-semibold text-secondary-wh40k">
        {defense ? 'Defense' : 'Offense'}
      </h4>
      {count === 0 ? (
        <p className="text-sm text-secondary-wh40k">No attempts</p>
      ) : (
        <>
          <p className="text-sm font-semibold tabular-nums">
            {format.format(pct)}% {rate}
          </p>
          <BarMeter
            size="sm"
            tone={defense ? 'success' : 'accent'}
            animate={false}
            value={pct}
            ariaLabel={zoneDisplayName(zone.zoneType) + ' · ' + rate}
          />
          <p className="text-xs text-secondary-wh40k">
            {positive != null && format.format(positive) + ' of '}
            {format.format(count)} {count === 1 ? 'attack' : 'attacks'} ·{' '}
            {format.format(average)} {defense ? 'conceded' : 'points'} per
            attack
          </p>
        </>
      )}
    </div>
  )
}

export default function ZoneStatsGrid({
  zones
}: {
  zones: (ZoneCell | MapStats)[]
}) {
  const [preview, show] = useState<{ src: string; name: string } | null>(null)
  const title = useId()
  return (
    <>
      <ul className="grid min-w-0 gap-(--kit-gap) md:grid-cols-2 xl:grid-cols-3">
        {zones.map((zone) => {
          const name = zoneDisplayName(zone.zoneType)
          const terrain = getZoneImageUrl(zone.zoneType)
          const board = 'id' in zone ? zone : null
          const assigned =
            board?.assignedPlayers ??
            (board?.assignedPlayer ? [board.assignedPlayer] : [])
          return (
            <li key={board?.id ?? zone.zoneType} className="min-w-0">
              <Panel className="h-full">
                <div className="flex items-center gap-2">
                  {terrain ? (
                    <button
                      type="button"
                      aria-haspopup="dialog"
                      aria-label={'View ' + name + ' terrain'}
                      onClick={() => show({ src: terrain, name })}
                      className="relative grid size-12 shrink-0 place-items-center rounded-lg border border-(--card-border) bg-(--bg-secondary) hover:bg-(--hover-bg)"
                    >
                      <WarZoneIcon zoneType={zone.zoneType} />
                      <ZoomIn
                        aria-hidden="true"
                        className="absolute -right-0.5 -bottom-0.5 size-4 rounded bg-(--dropdown-bg-solid) text-primary-wh40k"
                      />
                    </button>
                  ) : (
                    <WarZoneIcon zoneType={zone.zoneType} />
                  )}
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                      <h3 className="text-sm font-semibold wrap-anywhere text-primary-wh40k">
                        {name}
                      </h3>
                      {board?.status === 'destroyed' && (
                        <Chip tone="bad">Destroyed</Chip>
                      )}
                    </div>
                    {board && (
                      <p className="text-xs wrap-anywhere text-secondary-wh40k">
                        {assigned.length
                          ? 'Assigned to ' + assigned.join(', ')
                          : 'No assignment recorded'}
                      </p>
                    )}
                  </div>
                </div>
                <div className="mt-2 grid grid-cols-2 gap-3 divide-x divide-(--card-border) border-t border-(--card-border) pt-2">
                  <div className="min-w-0 pr-3">
                    <ZoneRate zone={zone} />
                  </div>
                  <ZoneRate zone={zone} defense />
                </div>
              </Panel>
            </li>
          )
        })}
      </ul>
      {preview && (
        <ModalShell
          size="sm"
          onClose={() => show(null)}
          titleId={title}
          closeLabel="Close terrain"
        >
          <h2 className="text-lg font-semibold wrap-anywhere" id={title}>
            {preview.name} terrain
          </h2>
          <Image
            src={preview.src}
            alt={preview.name + ' battlefield ground texture'}
            width={440}
            height={440}
            className="mx-auto max-h-[65dvh] w-full object-contain"
          />
        </ModalShell>
      )}
    </>
  )
}

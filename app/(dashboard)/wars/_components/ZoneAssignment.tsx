'use client'

import { useId, useState } from 'react'
import { Button } from '@tacticus/ui-kit'
import { ModalShell } from '@/app/components/ui/ModalShell'
import { zoneDisplayName } from '@/app/lib/war/war-naming'
import type { WarZoneConfig } from '@/app/api/war/zone-config/route'
import {
  capacity,
  movePlayer,
  placements,
  removePlayer,
  type Member
} from './zone-plan'
import { PlayerName, type MemberInfo, points } from './zoneManagementShared'
import { WarZoneIcon } from './WarZoneIcon'
import type { DraftControls } from './useZoneDraft'

export type Selection = { zoneId: string } | { player: string }
export type PlanningTeam = {
  zones: WarZoneConfig[]
  people: MemberInfo
  eligible: Member[]
  draft: DraftControls
}

export function ZoneAssignment({
  choice,
  close,
  team
}: {
  choice: Selection
  close: (placed?: string) => void
  team: PlanningTeam
}) {
  const title = useId()
  const [query, search] = useState('')
  const { zones, people, eligible, draft } = team
  const { plan, change, enabled } = draft
  const zone =
    'zoneId' in choice
      ? zones.find((z) => z.zoneId === choice.zoneId)
      : undefined
  const player = 'player' in choice ? choice.player : undefined
  const occupants = zone ? (plan.get(zone.zoneId) ?? []) : []
  const available = eligible.filter(
    (m) =>
      !occupants.includes(m.display_name) &&
      people
        .label(m.display_name)
        .toLowerCase()
        .includes(query.trim().toLowerCase())
  )
  const locations = zones.filter((z) =>
    zoneDisplayName(z.zoneId).toLowerCase().includes(query.trim().toLowerCase())
  )
  const canChoose =
    enabled &&
    (zone ? occupants.length < capacity : !!player && people.byName.has(player))
  function place(name: string, id: string) {
    if (
      !enabled ||
      !people.byName.has(name) ||
      !zones.some((z) => z.zoneId === id)
    )
      return
    const next = movePlayer(plan, name, id)
    if (plan === next) return
    change(
      next,
      people.label(name) + ' assigned to ' + zoneDisplayName(id) + '.'
    )
    close(id)
  }
  return (
    <ModalShell
      size="sm"
      onClose={() => close()}
      titleId={title}
      closeLabel="Close assignment"
    >
      {zone ? (
        <div className="flex items-center gap-2">
          <WarZoneIcon zoneType={zone.zoneId} />
          <div className="min-w-0">
            <h2 id={title} className="text-lg font-bold wrap-anywhere">
              {zoneDisplayName(zone.zoneId)}
            </h2>
            <p className="text-sm text-secondary-wh40k">
              <span className="capitalize">{zone.baseRarity}</span> ·{' '}
              {points.format(zone.recommendedPower)} recommended power
            </p>
            <p className="text-xs text-secondary-wh40k">
              {points.format(zone.score)} pts · {occupants.length} of {capacity}{' '}
              assigned
            </p>
          </div>
        </div>
      ) : (
        <h2 id={title} className="text-lg font-bold wrap-anywhere">
          Place {people.label(player ?? '')}
        </h2>
      )}
      {zone && (
        <div className="space-y-1">
          {occupants.length ? (
            occupants.map((name, i) => (
              <div
                key={
                  name +
                  '-' +
                  occupants.slice(0, i).filter((p) => p === name).length
                }
                className="flex min-h-11 items-center justify-between gap-2 text-sm"
              >
                <div className="min-w-0 flex-1">
                  <PlayerName name={name} people={people} large />
                  {!people.byName.has(name) && (
                    <p className="text-xs text-secondary-wh40k">
                      No unique roster match
                    </p>
                  )}
                </div>
                {enabled && (
                  <Button
                    type="button"
                    className="min-h-11 shrink-0"
                    variant="outline"
                    aria-label={'Remove ' + people.label(name)}
                    onClick={() => {
                      change(
                        removePlayer(plan, name, zone.zoneId),
                        people.label(name) +
                          ' removed from ' +
                          zoneDisplayName(zone.zoneId) +
                          '.'
                      )
                      close()
                    }}
                  >
                    Remove
                  </Button>
                )}
              </div>
            ))
          ) : (
            <p className="text-sm text-secondary-wh40k">Both positions open.</p>
          )}
        </div>
      )}
      {canChoose && (
        <div className="space-y-2 text-sm">
          <label className="block">
            <span className="font-medium">
              {zone ? 'Assign or move a player' : 'Choose a destination'}
            </span>
            <input
              className="mt-1 min-h-11 w-full rounded-lg border border-(--card-border) bg-(--input-bg) px-3 text-base sm:text-sm"
              type="search"
              placeholder={zone ? 'Find a player' : 'Find a zone'}
              value={query}
              onChange={(e) => search(e.target.value)}
            />
          </label>
          <div
            className="max-h-[42dvh] overflow-y-auto rounded-lg border border-(--card-border)"
            role="region"
            aria-label={zone ? 'Available players' : 'Destinations'}
            tabIndex={0}
          >
            {zone ? (
              available.length ? (
                available.map((m) => {
                  const name = m.display_name
                  const from = placements(plan, name)
                  return (
                    <button
                      type="button"
                      key={name}
                      onClick={() => place(name, zone.zoneId)}
                      className="block min-h-11 w-full border-b border-(--card-border) px-2 py-1.5 text-left last:border-b-0 hover:bg-(--hover-bg)"
                    >
                      <PlayerName name={name} people={people} large />
                      <span className="block pl-9 text-xs text-secondary-wh40k wrap-anywhere">
                        {from.length
                          ? 'Move from ' + from.map(zoneDisplayName).join(', ')
                          : 'Unassigned'}
                        {people.signedUp.has(name) && ' · Signed up'}
                      </span>
                    </button>
                  )
                })
              ) : (
                <p className="p-3 text-secondary-wh40k" role="status">
                  No matching players.
                </p>
              )
            ) : locations.length ? (
              locations.map((z) => {
                const here = plan.get(z.zoneId) ?? []
                const full = here.length >= capacity
                return (
                  <button
                    key={z.zoneId}
                    type="button"
                    disabled={full}
                    className="block min-h-11 w-full border-b border-(--card-border) p-2 text-left last:border-b-0 enabled:hover:bg-(--hover-bg) disabled:text-secondary-wh40k"
                    onClick={() => place(player!, z.zoneId)}
                  >
                    <span className="flex items-center justify-between gap-2 font-semibold">
                      {zoneDisplayName(z.zoneId)}
                      <span className="text-xs">
                        {full ? 'Full' : capacity - here.length + ' open'}
                      </span>
                    </span>
                    <span className="text-xs text-secondary-wh40k wrap-anywhere">
                      {here.map(people.label).join(', ') || 'Unassigned'}
                    </span>
                  </button>
                )
              })
            ) : (
              <p className="p-3 text-secondary-wh40k" role="status">
                No matching zones.
              </p>
            )}
          </div>
        </div>
      )}
      {enabled && zone && !canChoose && (
        <p className="text-sm text-secondary-wh40k">
          This zone is full. Remove a player to open a position.
        </p>
      )}
      <Button
        type="button"
        variant="outline"
        className="min-h-11 w-full"
        onClick={() => close()}
      >
        Done
      </Button>
    </ModalShell>
  )
}

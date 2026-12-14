'use client'

import { useState } from 'react'
import { Button, Panel } from '@tacticus/ui-kit'
import type { LiveZoneAssignment } from '../_hooks/useWarZoneData'
import { zoneDisplayName } from '@/app/lib/war/war-naming'
import { planChanges, updateFromLive } from './zone-plan'
import type { PlanningTeam } from './ZoneAssignment'

export default function LiveVsPlannedComparison({
  team,
  live
}: {
  team: PlanningTeam
  live: LiveZoneAssignment[]
}) {
  const [differencesOnly, filter] = useState(false)
  const { zones, people, draft } = team
  const { plan, enabled, change } = draft
  const shared = live.filter((row) =>
    zones.some((zone) => zone.zoneId === row.zone_type)
  )
  const rows = zones.map(({ zoneId: id }) => {
    const planned = plan.get(id) ?? []
    const reports = shared.filter((row) => row.zone_type === id)
    const synced = reports[0]?.assigned_players
    const status =
      reports.length > 1
        ? 'Multiple reports'
        : !synced
          ? 'Not reported'
          : synced.length === planned.length &&
              planned.every((n) => synced.includes(n))
            ? 'Match'
            : !synced.length
              ? 'Only planned'
              : !planned.length
                ? 'Only in game'
                : 'Different'
    const next =
      reports.length === 1 && status !== 'Match'
        ? updateFromLive(plan, reports, zones)
        : null
    return { id, planned, synced, status, next }
  })
  const matches = rows.filter((r) => r.status === 'Match').length
  const shown = differencesOnly
    ? rows.filter((r) => r.status !== 'Match')
    : rows
  const all = updateFromLive(plan, shared, zones)
  const count = all ? planChanges(plan, all).length : 0
  function list(players?: string[]) {
    return players
      ? players.map(people.label).join(', ') || 'Unassigned'
      : 'Unknown'
  }
  return (
    <Panel
      title="Game and plan"
      headingLevel={2}
      meta={
        matches +
        ' of ' +
        zones.length +
        ' positions match. Only reported positions can be copied.'
      }
      actions={
        <>
          <Button
            type="button"
            className="min-h-11"
            variant="outline"
            aria-pressed={differencesOnly}
            onClick={() => filter(!differencesOnly)}
          >
            {differencesOnly ? 'Show all' : 'Differences only'}
          </Button>
          {enabled && (
            <Button
              type="button"
              className="min-h-11"
              variant="outline"
              disabled={!all || !count}
              onClick={() => {
                if (all)
                  change(all, 'Copied the reported positions into the draft.')
              }}
            >
              Copy all reported
            </Button>
          )}
        </>
      }
    >
      {(!all || live.length !== shared.length) && (
        <p className="mb-2 text-sm text-secondary-wh40k" role="status">
          {live.length !== shared.length &&
            'Some live zones belong to another layout. '}
          {!all &&
            'The reported assignments overlap or exceed the available positions. Check each zone before copying.'}
        </p>
      )}
      {enabled && (
        <p className="mb-2 text-xs text-secondary-wh40k">
          Copying replaces the draft for that zone, including empty slots. A
          moved player leaves their previous zone.
        </p>
      )}
      {shown.length ? (
        <ul className="divide-y divide-(--card-border) border-y border-(--card-border)">
          {shown.map((row) => (
            <li
              key={row.id}
              className="grid min-w-0 items-center gap-2 py-2 text-sm sm:grid-cols-[1fr_2fr_auto]"
            >
              <div className="flex flex-wrap items-baseline justify-between gap-x-2 sm:block">
                <h3 className="font-semibold">{zoneDisplayName(row.id)}</h3>
                <p className="text-xs text-secondary-wh40k">{row.status}</p>
              </div>
              <dl className="grid grid-cols-2 gap-2 wrap-anywhere">
                <div>
                  <dt className="text-xs text-secondary-wh40k">In game</dt>
                  <dd>{list(row.synced)}</dd>
                </div>
                <div>
                  <dt className="text-xs text-secondary-wh40k">Plan</dt>
                  <dd>{list(row.planned)}</dd>
                </div>
              </dl>
              {enabled && (
                <Button
                  type="button"
                  className="min-h-11"
                  variant="outline"
                  aria-label={'Copy ' + zoneDisplayName(row.id) + ' to plan'}
                  disabled={!row.next}
                  onClick={() => {
                    if (row.next)
                      change(
                        row.next,
                        zoneDisplayName(row.id) + ' copied to the draft.'
                      )
                  }}
                >
                  Copy to plan
                </Button>
              )}
            </li>
          ))}
        </ul>
      ) : (
        <p role="status" className="text-sm">
          All positions match.
        </p>
      )}
    </Panel>
  )
}

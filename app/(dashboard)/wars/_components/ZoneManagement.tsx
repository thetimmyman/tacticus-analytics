'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Square, SquareCheck } from 'lucide-react'
import { Button, Panel, Skeleton } from '@tacticus/ui-kit'
import { useMemberLabels } from '@/app/hooks/useMemberLabels'
import { buildAvatarFrameMap } from '@/app/lib/utils/avatar'
import { zoneDisplayName } from '@/app/lib/war/war-naming'
import { guildWarSeasonIds } from '../maps/_data/guild-war-map'
import {
  useActiveWar,
  useLiveZoneAssignments,
  useWarParticipation
} from '../_hooks/useWarZoneData'
import { useAvatarFrames } from '../_hooks/useWarLineups'
import {
  capacity,
  levelFor,
  removePlayer,
  sortByLive,
  type Level
} from './zone-plan'
import { readLayout, readRoster } from './zone-storage'
import { useZoneDraft } from './useZoneDraft'
import { WarReadNotice } from './WarReadNotice'
import { ZonePlanReview } from './ZonePlanReview'
import { ZonePlannerActions } from './ZonePlannerActions'
import LiveVsPlannedComparison from './LiveVsPlannedComparison'
import BattlefieldSelectorPanel from './BattlefieldSelectorPanel'
import ZonePlanningBoard from './ZonePlanningBoard'

type ReadState = {
  error: unknown
  isFetching: boolean
  data: unknown
  refetch: () => Promise<unknown>
}
function Notice({ area, query }: { area: string; query: ReadState }) {
  return query.error ? (
    <WarReadNotice
      area={area}
      retry={() => void query.refetch()}
      busy={query.isFetching}
      stale={!!query.data}
    />
  ) : null
}

export default function ZoneManagement({
  guildCode,
  userRole,
  seasonId = guildWarSeasonIds[0] ?? '',
  findingPreference = false,
  preferredBattlefieldLevel: preferred
}: {
  guildCode: string
  userRole: string
  seasonId?: string
  findingPreference?: boolean
  preferredBattlefieldLevel?: Level
}) {
  const canManage = userRole === 'leader' || userRole === 'officer'
  const [picked, pick] = useState<Level>()
  const [compare, showComparison] = useState(false)
  const [useLive, reposition] = useState(false)
  const [filter, signed] = useState(false)
  const { labelFor } = useMemberLabels()
  const draft = useZoneDraft(guildCode, canManage)
  const { saved, plan } = draft
  const summary = useRef<HTMLParagraphElement>(null)
  const changed = useRef(false)
  useEffect(() => {
    if (
      changed.current &&
      !draft.dirty &&
      document.activeElement === document.body
    )
      summary.current?.focus()
    changed.current = draft.dirty
  }, [draft.dirty])
  const roster = useQuery({
    queryKey: ['war-plan-members', guildCode],
    queryFn: () => readRoster(guildCode),
    staleTime: 60_000,
    retry: false
  })
  const active = useActiveWar(guildCode)
  const id = active.data?.war_id
  const live = useLiveZoneAssignments(guildCode, id)
  const participation = useWarParticipation(guildCode, id)
  const avatars = useAvatarFrames()
  const members = roster.data?.members ?? []
  const recommended = levelFor(members)
  const current = active.data?.battlefield_level
  const level =
    picked ??
    preferred ??
    (current === 1 ||
    current === 2 ||
    current === 3 ||
    current === 4 ||
    current === 5
      ? current
      : (recommended?.level ?? 3))
  const checkingLevel =
    !picked &&
    (findingPreference ||
      (!preferred && (active.isLoading || (!current && roster.isLoading))))
  const layout = useQuery({
    enabled: !checkingLevel,
    queryKey: ['defense-layout', level, seasonId],
    queryFn: ({ signal }) => readLayout(level, seasonId, signal),
    staleTime: 30 * 60_000,
    retry: false
  })
  const defense = useMemo(
    () =>
      (live.data ?? []).filter(
        (z) => z.zone_number >= 1 && z.zone_number <= 15
      ),
    [live.data]
  )
  const synced = defense.length > 0
  const signedUp = new Set(
    (participation.data ?? []).flatMap((p) =>
      p.opted_in && p.display_name ? [p.display_name] : []
    )
  )
  const signedOnly = filter && !!id
  const CheckIcon = signedOnly ? SquareCheck : Square
  const eligible = members
    .filter((m) => !signedOnly || signedUp.has(m.display_name))
    .sort((a, b) => (b.player_level ?? 0) - (a.player_level ?? 0))
  const people = {
    label: labelFor,
    byName: new Map(members.map((m) => [m.display_name, m])),
    frames: buildAvatarFrameMap(avatars.data ?? []),
    signedUp
  }
  const zones = layout.data ?? []
  const other = [...plan].filter(
    ([key, names]) => names.length && !zones.some((z) => z.zoneId === key)
  )
  const positions = zones.flatMap((z) => plan.get(z.zoneId) ?? [])
  const assigned = new Set(positions.filter((n) => people.byName.has(n)))
  const open = zones.reduce(
    (n, z) => n + Math.max(0, capacity - (plan.get(z.zoneId)?.length ?? 0)),
    0
  )
  const eligibleAssigned = eligible.filter((m) =>
    assigned.has(m.display_name)
  ).length
  const missing = Array.from(
    new Set(positions.filter((n) => !people.byName.has(n)))
  )
  const duplicates = roster.data?.duplicates ?? []
  const ordered = useLive && synced ? sortByLive(zones, defense) : zones
  const team = { draft, eligible, people, zones: ordered }
  const ready = !checkingLevel && !!layout.data && !!roster.data && !!saved.data
  const pending =
    checkingLevel || layout.isLoading || roster.isLoading || saved.isLoading

  return (
    <>
      <Notice area="zone layout" query={layout} />
      <Notice area="zone roster" query={roster} />
      <Notice area="saved plan" query={saved} />
      <Notice area="active war" query={active} />
      <Notice area="live positions" query={live} />
      <Notice area="sign-ups" query={participation} />
      <Panel
        title="Defense plan"
        headingLevel={2}
        className="[&>div:first-child]:items-center [&>div:first-child>div:first-child]:basis-28 [&>div:first-child>div:first-child]:grow [&>div:first-child>div:last-child]:basis-auto"
        meta={
          <>
            {active.data && (
              <>vs {active.data.opponent_guild_name || 'Unknown opponent'}</>
            )}
            {!canManage && (
              <span className="block">
                Officers and leaders manage these assignments.
              </span>
            )}
          </>
        }
        actions={
          synced && (
            <>
              <Button
                type="button"
                className="min-h-11 px-2 text-sm"
                variant="outline"
                aria-pressed={compare}
                onClick={() => showComparison(!compare)}
              >
                {compare ? 'Back to plan' : 'Compare'}
              </Button>
              <Button
                type="button"
                className="min-h-11 px-2 text-sm"
                variant={useLive ? 'default' : 'outline'}
                aria-pressed={useLive}
                title="Reposition the planning grid to match live zone numbers"
                onClick={() => reposition(!useLive)}
              >
                Live layout
              </Button>
            </>
          )
        }
      >
        <div className="space-y-2">
          <BattlefieldSelectorPanel
            level={level}
            pick={pick}
            preferred={preferred}
            recommended={recommended}
            current={current}
          />
          {ready && (
            <>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-(--card-border) pt-2 text-sm tabular-nums">
                <span>
                  <strong>
                    {eligibleAssigned}/{eligible.length}
                  </strong>{' '}
                  assigned
                </span>
                <span>
                  <strong>{open}</strong> open {open === 1 ? 'slot' : 'slots'}
                </span>
                {synced && (
                  <span>
                    <strong>
                      {defense.reduce(
                        (n, z) => n + z.assigned_players.length,
                        0
                      )}
                    </strong>{' '}
                    in game
                  </span>
                )}
                {id && (signedUp.size > 0 || filter) && (
                  <button
                    type="button"
                    role="checkbox"
                    className="flex min-h-11 cursor-pointer items-center gap-2 rounded-lg px-1 text-sm hover:bg-(--hover-bg)"
                    aria-checked={signedOnly}
                    onClick={() => signed(!signedOnly)}
                  >
                    <CheckIcon aria-hidden className="size-5 shrink-0" />
                    Signed up only ({signedUp.size})
                  </button>
                )}
                {draft.enabled && (
                  <ZonePlannerActions team={team} signedOnly={signedOnly} />
                )}
              </div>
              {signedOnly && (
                <p className="text-xs text-secondary-wh40k">
                  Showing signed-up players. Existing assignments stay visible.
                </p>
              )}
              {duplicates.length > 0 && (
                <p role="status" className="text-sm wrap-anywhere">
                  Shared names cannot be assigned individually. Check{' '}
                  {duplicates.map(labelFor).join(', ')}.
                </p>
              )}
              {missing.length > 0 && (
                <p role="status" className="text-sm wrap-anywhere">
                  No unique roster match for {missing.map(labelFor).join(', ')}.
                  Their saved assignments are still shown.
                </p>
              )}
              {other.length > 0 && (
                <details>
                  <summary className="min-h-11 cursor-pointer py-3 text-sm font-medium">
                    Other layouts · {other.length}{' '}
                    {other.length === 1 ? 'zone' : 'zones'}
                  </summary>
                  <p className="mb-2 text-xs text-secondary-wh40k">
                    These assignments are shared with other layouts. They occupy
                    no slots on this board.
                  </p>
                  {other.map(([key, names]) => (
                    <div key={key} className="text-sm">
                      <h3 className="font-medium">{zoneDisplayName(key)}</h3>
                      {Array.from(new Set(names)).map((n) => (
                        <div
                          className="flex flex-wrap items-center justify-between gap-2 py-1"
                          key={n}
                        >
                          <span className="wrap-anywhere">{labelFor(n)}</span>
                          {draft.enabled && (
                            <Button
                              type="button"
                              variant="outline"
                              className="min-h-11"
                              aria-label={
                                'Remove ' +
                                labelFor(n) +
                                ' from ' +
                                zoneDisplayName(key)
                              }
                              onClick={() =>
                                draft.change(
                                  removePlayer(plan, n, key),
                                  labelFor(n) +
                                    ' removed from ' +
                                    zoneDisplayName(key) +
                                    '.'
                                )
                              }
                            >
                              Remove
                            </Button>
                          )}
                        </div>
                      ))}
                    </div>
                  ))}
                </details>
              )}
              <p
                role="status"
                ref={summary}
                tabIndex={-1}
                aria-atomic="true"
                className="scroll-mt-20 text-sm wrap-anywhere empty:hidden"
              >
                {draft.status}
                {draft.dirty && ' Unsaved changes.'}
              </p>
            </>
          )}
          {!ready && draft.dirty && (
            <p role="status" className="text-sm">
              Your draft is preserved. Return to the previous layout or retry to
              edit it.
            </p>
          )}
        </div>
      </Panel>
      {pending && (
        <div role="status">
          <span className="sr-only">Loading defense plan…</span>
          <Skeleton className="h-64 rounded-xl" />
        </div>
      )}
      {ready &&
        (compare && synced ? (
          <LiveVsPlannedComparison team={team} live={defense} />
        ) : (
          <ZonePlanningBoard team={team} />
        ))}
      {canManage && <ZonePlanReview draft={draft} label={labelFor} />}
    </>
  )
}

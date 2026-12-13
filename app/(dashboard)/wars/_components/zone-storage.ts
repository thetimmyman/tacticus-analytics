import { dbClient } from '@/app/lib/db/client'
import { guildRosterQuery } from '@/app/lib/data/guild-roster'
import type { WarZoneLayout } from '@/app/api/war/zone-config/route'
import {
  uniqueRoster,
  reviewSave,
  planChanges,
  type Level,
  type Plan,
  type PlanChange
} from './zone-plan'

export async function readRoster(guild: string) {
  const db = dbClient()
  const { data, error } = await guildRosterQuery(
    db,
    guild,
    'display_name, player_level, avatar_unit_id'
  ).order('display_name')
  if (
    error?.message?.includes('column') &&
    error.message.includes('does not exist')
  ) {
    const fallback = await guildRosterQuery(db, guild, 'display_name').order(
      'display_name'
    )
    if (fallback.error || !fallback.data) throw new Error('Roster unavailable')
    return uniqueRoster(
      fallback.data.map(({ display_name }) => ({
        display_name,
        player_level: null,
        avatar_unit_id: null
      }))
    )
  }
  if (error || !data) throw new Error('Roster unavailable')
  return uniqueRoster(data)
}

export async function readLayout(
  level: Level,
  season: string,
  signal: AbortSignal
) {
  const query = new URLSearchParams({ bf: String(level), season })
  const response = await fetch('/api/war/zone-config?' + query.toString(), {
    signal
  })
  if (!response.ok) throw new Error('Layout unavailable')
  const data: WarZoneLayout = await response.json()
  if (
    data.seasonId !== season ||
    !Array.isArray(data.zones) ||
    !data.zones.length ||
    new Set(data.zones.map((zone) => zone.zoneId)).size !== data.zones.length
  )
    throw new Error('Layout incomplete')
  return data.zones
}

function assignments(
  rows: { zone_id: string; assigned_players: string[] | null }[]
): Plan {
  return new Map(rows.map((row) => [row.zone_id, row.assigned_players ?? []]))
}

export async function readPlan(guild: string): Promise<Plan> {
  const { data, error } = await dbClient()
    .from('guild_war_zone_assignments')
    .select('zone_id,assigned_players')
    .eq('guild_code', guild)
  if (error || !data) throw new Error('Plan unavailable')
  return assignments(data)
}

export async function savePlan(guild: string, changes: PlanChange[]) {
  const next = reviewSave(await readPlan(guild), changes)
  if (!next) return null
  if (!next.writes.length) return next.merged
  const now = new Date().toISOString()
  const rows = next.writes.map(({ zoneId, after }) => ({
    guild_code: guild,
    zone_id: zoneId,
    assigned_players: after,
    updated_at: now
  }))
  const { error, data } = await dbClient()
    .from('guild_war_zone_assignments')
    .upsert(rows, { onConflict: 'guild_code,zone_id' })
    .select('zone_id,assigned_players')
  if (error || !data || data.length !== rows.length)
    throw new Error('Save not confirmed')
  const received = assignments(data)
  if (
    next.writes.some((c) => !received.has(c.zoneId)) ||
    planChanges(assignments(rows), received).length
  )
    throw new Error('Unexpected saved plan')
  return next.merged
}

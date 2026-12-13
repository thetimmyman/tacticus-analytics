import { dbClient } from '@/app/lib/db/client'

const columns =
  'preferred_battlefield_level, strategy_notes, auto_pick_battlefield_level, war_notifications_enabled, updated_at'
export type Strategy = {
  preferred_battlefield_level: number | null
  strategy_notes: string
  auto_pick_battlefield_level: boolean
  war_notifications_enabled: boolean
}
export type SavedStrategy = {
  values: Strategy
  version: string | null
  exists: boolean
}
function settings(
  row: {
    preferred_battlefield_level: number | null
    strategy_notes: string | null
    auto_pick_battlefield_level: boolean | null
    war_notifications_enabled: boolean | null
    updated_at: string | null
  } | null
): SavedStrategy {
  return {
    exists: !!row,
    version: row?.updated_at ?? null,
    values: {
      preferred_battlefield_level: row?.preferred_battlefield_level ?? null,
      strategy_notes: row?.strategy_notes ?? '',
      auto_pick_battlefield_level: row?.auto_pick_battlefield_level ?? false,
      war_notifications_enabled: row?.war_notifications_enabled ?? true
    }
  }
}
export function sameStrategy(a: Strategy, b: Strategy) {
  return (
    a.preferred_battlefield_level === b.preferred_battlefield_level &&
    a.strategy_notes === b.strategy_notes &&
    a.auto_pick_battlefield_level === b.auto_pick_battlefield_level &&
    a.war_notifications_enabled === b.war_notifications_enabled
  )
}
export async function readStrategy(guild: string) {
  const { data, error } = await dbClient()
    .from('guild_war_settings')
    .select(columns)
    .eq('guild_code', guild)
    .maybeSingle()
  if (error) throw new Error('Strategy unavailable')
  return settings(data)
}

// The table trigger advances updated_at. A stale edit must not replace a newer one.
export async function saveStrategy(
  guild: string,
  base: SavedStrategy,
  values: Strategy
) {
  const table = dbClient().from('guild_war_settings')
  function update() {
    const query = table.update(values).eq('guild_code', guild)
    return base.version === null
      ? query.is('updated_at', null)
      : query.eq('updated_at', base.version)
  }
  const mutation = base.exists
    ? update()
    : table.insert({ guild_code: guild, ...values })
  const { data, error } = await mutation.select(columns).maybeSingle()
  if (error && error.code !== '23505') throw new Error('Save unavailable')
  if (!data || error) {
    // The request may have succeeded and lost its response. Verify before
    // reporting a conflict, including concurrent creation of the first row.
    const current = await readStrategy(guild)
    return current.exists && sameStrategy(current.values, values)
      ? current
      : null
  }
  const saved = settings(data)
  if (!sameStrategy(saved.values, values)) throw new Error('Save not confirmed')
  return saved
}

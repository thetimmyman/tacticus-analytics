/**
 * How long background syncs wait before they check a guild again, in seconds.
 * A tier says how recently a current member opened this site, not how much the
 * guild plays. The database function sync_tier_for_last_visit defines it.
 */
type SyncTier = 'active' | 'warm' | 'dormant'
type TierCadence = Readonly<Record<SyncTier, number>>

const MINUTE = 60
const HOUR = 60 * MINUTE

export const RAID_CADENCE_SECONDS: TierCadence = {
  active: HOUR,
  warm: 4 * HOUR,
  dormant: 12 * HOUR
}

/** Guilds with realtime_sync on, in the run that serves only them. */
export const REALTIME_CADENCE_SECONDS = 90

/**
 * Active leaves the half-hour roster sweep ten minutes for a slow pass. For
 * these, get_player_roster_refresh_candidates works the tier out from visits at
 * each check. Realtime guilds and guilds with no recorded visit use active.
 */
export const ROSTER_CADENCE_SECONDS: TierCadence = {
  active: 20 * MINUTE,
  warm: 4 * HOUR,
  dormant: 12 * HOUR
}

/**
 * Raid sync reads the stored guild_config.sync_tier. A missing or unknown one
 * counts as active, so it never slows a guild.
 */
export function resolveRaidCadenceSeconds(guild: {
  realtimeSync?: boolean | null
  syncTier?: string | null
}): number {
  if (guild.realtimeSync === true) return REALTIME_CADENCE_SECONDS
  const tier = guild.syncTier
  return RAID_CADENCE_SECONDS[
    tier === 'warm' || tier === 'dormant' ? tier : 'active'
  ]
}

/**
 * How long background syncs wait before they check a guild again, in seconds.
 * The tier is guild_config.sync_tier. It says how recently a current member
 * opened this site, not how much the guild plays the game.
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
 * Active leaves the half-hour roster sweep ten minutes for a slow pass. The
 * database chooses the tier (get_player_roster_refresh_candidates) and uses the
 * active wait whenever recent visits or realtime_sync contradict a quiet one.
 */
export const ROSTER_CADENCE_SECONDS: TierCadence = {
  active: 20 * MINUTE,
  warm: 4 * HOUR,
  dormant: 12 * HOUR
}

/** A missing or unknown tier counts as active, so it never slows a guild. */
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

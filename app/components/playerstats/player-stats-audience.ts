/**
 * Who can see a player's stats page, derived from the real gates: the player
 * (`/player-stats`), and officers+ via `/guild-ops/player-lookup` for any guild in
 * their `cluster_code`. Keep in sync with those gates.
 */
export const PLAYER_STATS_AUDIENCE: readonly string[] = [
  'the player',
  'all officers and leaders in their cluster'
] as const

export const PLAYER_STATS_AUDIENCE_FOOTNOTE =
  'Officers and leaders of every guild in the same cluster can open this report.'

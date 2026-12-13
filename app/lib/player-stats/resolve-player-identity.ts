import type { SupabaseClient } from '@supabase/supabase-js'
import { createComponentLogger } from '@/app/lib/logging'
const logger = createComponentLogger('lib.player-stats.resolve-player-identity')

export interface PlayerIdentityResult {
  playerId: string | null
  displayNames: string[]
}

export async function resolvePlayerIdentity(
  supabase: SupabaseClient,
  playerName: string,
  guildCode: string,
  season?: string
): Promise<PlayerIdentityResult> {
  try {
    const { data: playerMapping, error: mappingError } = await supabase
      .from('player_mapping')
      .select('player_id')
      .eq('display_name', playerName)
      .eq('is_current', true)
      .eq('guild_code', guildCode)
      .maybeSingle()

    if (!playerMapping && !mappingError && season) {
      // A former member can be selected from the season's battle list.
      // Never choose among namesakes or infer an ID from a partial page.
      const { data, count, error } = await supabase
        .from('EOT_GR_data')
        .select('userId', { count: 'exact' })
        .eq('Guild', guildCode)
        .eq('Season', season)
        .eq('displayName', playerName)
        .eq('damageType', 'Battle')
        .order('startedOn', { ascending: false })
      const first = data?.[0]?.userId?.trim()
      if (
        !error &&
        first &&
        data &&
        count === data.length &&
        data.every((row) => row.userId?.trim() === first)
      ) {
        return { playerId: first, displayNames: [playerName] }
      }
    }

    if (!playerMapping?.player_id || mappingError) {
      return { playerId: null, displayNames: [playerName] }
    }

    const { data: allMappings } = await supabase
      .from('player_mapping')
      .select('display_name')
      .eq('player_id', playerMapping.player_id)

    const displayNames =
      allMappings && allMappings.length > 0
        ? [...new Set(allMappings.map((m) => m.display_name).filter(Boolean))]
        : [playerName]

    if (process.env.NODE_ENV === 'development') {
      logger.debug(
        { historicalNameCount: displayNames.length },
        'Resolved historical player identity aliases'
      )
    }

    return { playerId: playerMapping.player_id, displayNames }
  } catch (mappingError) {
    logger.warn(
      { mappingError: mappingError },
      'Could not resolve player_id for historical performance:'
    )
    return { playerId: null, displayNames: [playerName] }
  }
}

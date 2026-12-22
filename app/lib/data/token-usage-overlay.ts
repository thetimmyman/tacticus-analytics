import { db } from '@/app/lib/db'
import { calculateTokenAvailability } from '@/app/lib/calculations/token-calculation'
import { normalizeGuildIdentifier } from '@/app/lib/format/guild'

export interface TokenAvailabilityRow {
  player_id: string
  display_name: string
  tokens_used: number
  max_possible: number
  bombs_used?: number
  bombs_available?: number
  tokens_available: number
  token_next_in_seconds: number | null
  bombs_available_live: number
  bomb_next_in_seconds: number | null
}

export async function getTokenUsageOverlay(
  guild: string,
  season: string
): Promise<TokenAvailabilityRow[]> {
  const normalizedGuild = normalizeGuildIdentifier(guild)
  const { getTokenUsage } = await import('@/app/lib/data/token-usage')
  const usage = await getTokenUsage(normalizedGuild, season)

  const supabase = await db()
  const { data: rawBattles } = await supabase
    .from('EOT_GR_data')
    .select('userId, displayName, damageType, startedOn')
    .eq('Guild', normalizedGuild)
    .in('damageType', ['Battle', 'Bomb'])
    .not('userId', 'is', null)
    .order('startedOn', { ascending: false })

  // Use the stable player ID; retain the erasure boundary for tombstoned history.
  const battleKey = (id: string, name: string | null) =>
    JSON.stringify([id, name?.startsWith('[DELETED_USER_') ? name : null])
  const battlesByPlayerId = new Map<
    string,
    {
      displayName: string
      damageType: 'Battle' | 'Bomb'
      startedOn: string | null
    }[]
  >()
  if (Array.isArray(rawBattles)) {
    rawBattles.forEach((row) => {
      if (!row.userId) return
      const key = battleKey(row.userId, row.displayName)
      const arr = battlesByPlayerId.get(key) || []
      arr.push({
        displayName: row.displayName ?? '',
        damageType: row.damageType as 'Battle' | 'Bomb',
        startedOn: row.startedOn
      })
      battlesByPlayerId.set(key, arr)
    })
  }

  return usage.map((row) => {
    const avail = calculateTokenAvailability(
      battlesByPlayerId.get(battleKey(row.player_id, row.display_name)) || []
    )

    return {
      player_id: row.player_id,
      display_name: row.display_name,
      tokens_used: row.tokens_used,
      max_possible: row.max_possible,
      bombs_used: row.bombs_used ?? 0,
      bombs_available: row.bombs_available ?? 0,
      tokens_available: avail.tokensAvailable,
      token_next_in_seconds: avail.tokenNextSeconds ?? null,
      bombs_available_live: avail.bombsAvailable,
      bomb_next_in_seconds: avail.bombNextSeconds ?? null
    }
  })
}

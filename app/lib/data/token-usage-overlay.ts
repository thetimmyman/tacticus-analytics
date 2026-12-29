import { db } from '@/app/lib/db'
import type { TypedSupabaseClient } from '@tacticus/app-core/types'
import type { TokenUsageData } from './token-usage'
import { calculateTokenAvailability } from '@/app/lib/calculations/token-calculation'
import { normalizeGuildIdentifier } from '@/app/lib/format/guild'
import { tokenIdentityKey, isErasedTokenName } from './token-identity'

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

async function loadBattles(
  supabase: TypedSupabaseClient,
  normalizedGuild: string
) {
  const { data: rawBattles } = await supabase
    .from('EOT_GR_data')
    .select('userId, displayName, damageType, startedOn')
    .eq('Guild', normalizedGuild)
    .in('damageType', ['Battle', 'Bomb'])
    .not('userId', 'is', null)
    .order('startedOn', { ascending: false })
  return Array.isArray(rawBattles) ? rawBattles : []
}

// Keep the same ordered guild window. Filtering in SQL would change which
// battles fall inside the server's row limit.
export async function getPersonalTokenAvailability(
  supabase: TypedSupabaseClient,
  guild: string,
  member: Pick<TokenUsageData, 'player_id' | 'display_name'>
) {
  if (!member.player_id || isErasedTokenName(member.display_name)) return
  const rows = await loadBattles(supabase, normalizeGuildIdentifier(guild))
  const history = []
  for (const row of rows) {
    if (row.userId !== member.player_id || isErasedTokenName(row.displayName))
      continue
    history.push({
      displayName: row.displayName ?? '',
      damageType: row.damageType as 'Battle' | 'Bomb',
      startedOn: row.startedOn
    })
  }
  return calculateTokenAvailability(history)
}

export async function getTokenUsageOverlay(
  guild: string,
  season: string
): Promise<TokenAvailabilityRow[]> {
  const normalizedGuild = normalizeGuildIdentifier(guild)
  const { getTokenUsage } = await import('@/app/lib/data/token-usage')
  const usage = await getTokenUsage(normalizedGuild, season)
  const rawBattles = await loadBattles(await db(), normalizedGuild)

  // Use the stable player ID; retain the erasure boundary for tombstoned history.
  const battlesByPlayerId = new Map<
    string,
    {
      displayName: string
      damageType: 'Battle' | 'Bomb'
      startedOn: string | null
    }[]
  >()
  rawBattles.forEach((row) => {
    const key = tokenIdentityKey(row.userId, row.displayName)
    if (key === null) return
    const arr = battlesByPlayerId.get(key) || []
    arr.push({
      displayName: row.displayName ?? '',
      damageType: row.damageType as 'Battle' | 'Bomb',
      startedOn: row.startedOn
    })
    battlesByPlayerId.set(key, arr)
  })

  return usage.map((row) => {
    const avail = calculateTokenAvailability(
      battlesByPlayerId.get(
        tokenIdentityKey(row.player_id, row.display_name) ?? ''
      ) || []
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

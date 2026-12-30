import type { GuildConfig } from '@tacticus/app-core/types'
import { callRpc, toIntegerOrNull } from '../worker-utils'
import type {
  BattleValidationRow,
  ServiceSupabaseClient,
  SyncJob,
  WorkerResult
} from '../worker-types'

// About a week and a half of battles for a very active guild, so each new one is
// checked on many daily runs.
const RECENT_BATTLES_CHECKED = 1000

export async function processValidationSync(
  job: SyncJob,
  _config: GuildConfig,
  supabase: ServiceSupabaseClient,
  result: WorkerResult
) {
  // Newest first: a duplicate can only arrive with newly written rows.
  const { data: battleData } = await supabase
    .from('EOT_GR_data')
    .select('id, userId, encounterId, startedOn, damageType')
    .eq('Guild', job.guild_code)
    .order('timestamp', { ascending: false, nullsFirst: false })
    .order('startedOn', { ascending: false, nullsFirst: false })
    .limit(RECENT_BATTLES_CHECKED)

  const seen = new Set<string>()
  const duplicateIds: number[] = []
  // Oldest id first, so the first copy written is the one kept.
  const validationRows = [
    ...((battleData as BattleValidationRow[] | null) ?? [])
  ].sort((a, b) => a.id - b.id)

  for (const row of validationRows) {
    const encounterId = toIntegerOrNull(row?.encounterId)
    if (!row?.userId || encounterId === null || !row.startedOn) continue
    // A battle and a bomb can share a start second; both are real.
    const compositeKey = `${row.userId}-${encounterId}-${row.startedOn}-${row.damageType}`
    if (seen.has(compositeKey)) {
      duplicateIds.push(row.id)
    }
    seen.add(compositeKey)
  }

  if (duplicateIds.length > 0) {
    result.errors.push(`Found ${duplicateIds.length} duplicate battles`)

    await supabase.from('EOT_GR_data').delete().in('id', duplicateIds)
  }

  const { data: unmappedPlayersData } = await callRpc<unknown[]>(
    supabase,
    'get_unmapped_players',
    {
      p_guild_code: job.guild_code
    }
  )
  const unmappedPlayers = unmappedPlayersData ?? []

  if (unmappedPlayers.length > 0) {
    result.errors.push(`Found ${unmappedPlayers.length} unmapped players`)
  }

  const dataQuality =
    100 - (duplicateIds.length / (battleData?.length || 1)) * 100

  await supabase.from('sync_health').upsert(
    {
      guild_code: job.guild_code,
      data_completeness: dataQuality,
      duplicate_battles: duplicateIds.length,
      missing_players: unmappedPlayers.length,
      updated_at: new Date().toISOString()
    },
    {
      onConflict: 'guild_code'
    }
  )

  result.recordsProcessed = battleData?.length || 0
}

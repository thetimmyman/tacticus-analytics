import type { TypedSupabaseClient } from '@tacticus/app-core/types'
import { Errors } from '@/app/lib/errors/AppError'

export type PrimarySource = 'playbook' | 'global_thresholds'
export const isPrimarySource = (value: unknown): value is PrimarySource =>
  value === 'playbook' || value === 'global_thresholds'

export const SETTINGS_FIELDS =
  'primary_source, strength_target_rarity_set, tier_optimal_pct, tier_strong_pct, tier_suitable_pct, updated_at'
export const DEFAULT_TIERS = { optimal: 100, strong: 80, suitable: 60 }

const rankRaritySet = (value: string) =>
  (value.startsWith('M') ? 100 : 0) + Number(value.slice(1))
export async function fetchAvailableRaritySets(client: TypedSupabaseClient) {
  const { data, error } = await client.rpc(
    'get_meta_atlas_distinct_rarity_sets'
  )
  if (error || !data)
    throw Errors.fromResponse(503, { error: 'Scoring stages are unavailable.' })
  return [
    ...new Set(
      data
        .map((row) => row.rarity_set)
        .filter((stage) => /^[LM]\d+$/.test(stage))
    )
  ].sort((a, b) => rankRaritySet(b) - rankRaritySet(a))
}
export async function loadConfigRow(
  client: TypedSupabaseClient,
  guildCode: string
) {
  const { data, error } = await client
    .from('guild_roster_scoring_config')
    .select(SETTINGS_FIELDS)
    .eq('guild_code', guildCode)
    .maybeSingle()
  if (error)
    throw Errors.fromResponse(503, {
      error: 'Scoring settings are unavailable.'
    })
  return data
}

export function buildConfigResponse(
  guildCode: string,
  row: Awaited<ReturnType<typeof loadConfigRow>>,
  stages: string[],
  canEdit: boolean
) {
  const stage = row?.strength_target_rarity_set
  const defaultStage = stages[0] ?? null
  const primary: PrimarySource = isPrimarySource(row?.primary_source)
    ? row.primary_source
    : 'playbook'
  return {
    guild_code: guildCode,
    updated_at: row?.updated_at ?? null,
    configured_stage: stage && stages.includes(stage) ? stage : null,
    config: {
      primary_source: primary,
      strength_target_rarity_set:
        stage && stages.includes(stage) ? stage : defaultStage,
      tier_optimal_pct: row?.tier_optimal_pct ?? DEFAULT_TIERS.optimal,
      tier_strong_pct: row?.tier_strong_pct ?? DEFAULT_TIERS.strong,
      tier_suitable_pct: row?.tier_suitable_pct ?? DEFAULT_TIERS.suitable
    },
    available_rarity_sets: stages,
    default_rarity_set: defaultStage,
    can_edit: canEdit
  }
}

export async function readScoringConfig(
  client: TypedSupabaseClient,
  guildCode: string,
  canEdit: boolean
) {
  const [row, stages] = await Promise.all([
    loadConfigRow(client, guildCode),
    fetchAvailableRaritySets(client)
  ])
  return buildConfigResponse(guildCode, row, stages, canEdit)
}

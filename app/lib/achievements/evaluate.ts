import { plannerBatch } from '@tacticus/solver-core/wasmLoader'
import { initNodeSolver } from '../boss-assignments/init-node-solver'
import { raidHistory, type BattleRow } from './raid-history'
import type { TypedSupabaseClient } from '@tacticus/app-core/types'
import {
  ACHIEVEMENT_CATALOG,
  getAchievementMetricValue,
  isAchievementUnlocked,
  type AchievementDefinition,
  type AchievementStats
} from './catalog'
import {
  findVerifiedDiscordForMapping,
  resolveVerifiedDiscordIdentities
} from '@/app/lib/auth/verified-player-authority'

interface UnlockedAchievement {
  achievement_key: string
  value?: Record<string, unknown>
}

export interface AchievementPlayerContext {
  mappingId?: number | null
  userId?: string | null
  playerId: string
  displayName?: string | null
  guildCode?: string | null
  clusterCode?: string | null
  playerPower?: number | null
  playerLevel?: number | null
  tacticusApiKeyEncrypted?: string | null
  tacticusShareUrl?: string | null
  discordUserId?: string | null
  timezone?: string | null
  primaryBoss?: string | null
  secondaryBoss?: string | null
  primaryTeam?: string | null
  secondaryTeam?: string | null
  tertiaryTeam?: string | null
  isAppAdmin?: boolean | null
}

export interface AchievementEvaluationOptions {
  includeVotlwAwards?: boolean
  strict?: boolean
}

export interface AchievementEvaluation {
  unlocked: UnlockedAchievement[]
  stats: AchievementStats
  player: AchievementPlayerContext | null
}

interface RosterRow {
  rank_name: string | null
  rarity: string | null
  xp_level: number | null
  active_ability_level: number | null
  passive_ability_level: number | null
}

interface VotlwAwardPayload {
  player?: string | null
  value?: number | null
}

interface VotlwSetWinnerRow {
  gold?: VotlwAwardPayload | null
  silver?: VotlwAwardPayload | null
  bronze?: VotlwAwardPayload | null
  mostDamage?: VotlwAwardPayload | null
  sideBoss1?: VotlwAwardPayload | null
  sideBoss2?: VotlwAwardPayload | null
  biggestHit?: VotlwAwardPayload | null
}

function toNumber(value: number | null | undefined): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : 0
}

function normalizeName(value: string | null | undefined): string {
  return (value ?? '').trim().toLowerCase()
}

async function resolvePlayerContext(
  supabase: TypedSupabaseClient,
  playerId: string,
  context?: Partial<AchievementPlayerContext>,
  strict = false
): Promise<AchievementPlayerContext | null> {
  if (context?.playerId) {
    return canonicalizeDiscordContext(
      supabase,
      {
        playerId: context.playerId,
        mappingId: context.mappingId ?? null,
        userId: context.userId ?? null,
        displayName: context.displayName ?? null,
        guildCode: context.guildCode ?? null,
        clusterCode: context.clusterCode ?? null,
        playerPower: context.playerPower ?? null,
        playerLevel: context.playerLevel ?? null,
        tacticusApiKeyEncrypted: context.tacticusApiKeyEncrypted ?? null,
        tacticusShareUrl: context.tacticusShareUrl ?? null,
        discordUserId: context.discordUserId ?? null,
        timezone: context.timezone ?? null,
        primaryBoss: context.primaryBoss ?? null,
        secondaryBoss: context.secondaryBoss ?? null,
        primaryTeam: context.primaryTeam ?? null,
        secondaryTeam: context.secondaryTeam ?? null,
        tertiaryTeam: context.tertiaryTeam ?? null,
        isAppAdmin: context.isAppAdmin ?? null
      },
      strict
    )
  }

  const { data } = await supabase
    .from('player_mapping')
    .select(
      'id,user_id,player_id,display_name,guild_code,cluster_code,player_power,player_level,tacticus_api_key_encrypted,tacticus_share_url,discord_user_id,timezone,primary_boss,secondary_boss,primary_team,secondary_team,tertiary_team,is_app_admin'
    )
    .eq('player_id', playerId)
    .eq('is_current', true)
    .maybeSingle()

  if (!data?.player_id) return null

  return canonicalizeDiscordContext(
    supabase,
    {
      mappingId: data.id ?? null,
      userId: data.user_id ?? null,
      playerId: data.player_id,
      displayName: data.display_name ?? null,
      guildCode: data.guild_code ?? null,
      clusterCode: data.cluster_code ?? null,
      playerPower: data.player_power ?? null,
      playerLevel: data.player_level ?? null,
      tacticusApiKeyEncrypted: data.tacticus_api_key_encrypted ?? null,
      tacticusShareUrl: data.tacticus_share_url ?? null,
      discordUserId: data.discord_user_id ?? null,
      timezone: data.timezone ?? null,
      primaryBoss: data.primary_boss ?? null,
      secondaryBoss: data.secondary_boss ?? null,
      primaryTeam: data.primary_team ?? null,
      secondaryTeam: data.secondary_team ?? null,
      tertiaryTeam: data.tertiary_team ?? null,
      isAppAdmin: data.is_app_admin ?? null
    },
    strict
  )
}

async function canonicalizeDiscordContext(
  supabase: TypedSupabaseClient,
  player: AchievementPlayerContext,
  strict: boolean
): Promise<AchievementPlayerContext> {
  if (!player.discordUserId || !player.mappingId || !player.userId) {
    return { ...player, discordUserId: null }
  }
  const verified = await resolveVerifiedDiscordIdentities(
    supabase,
    [player.discordUserId],
    { strict }
  )
  const match = findVerifiedDiscordForMapping(verified, {
    mappingId: player.mappingId,
    playerId: player.playerId,
    userId: player.userId,
    guildCode: player.guildCode,
    discordUserId: player.discordUserId
  })
  return { ...player, discordUserId: match?.discordUserId ?? null }
}

async function fetchRosterRows(
  supabase: TypedSupabaseClient,
  player: AchievementPlayerContext,
  strict = false
): Promise<RosterRow[]> {
  if (player.userId && player.mappingId) {
    const { data, error } = await supabase
      .from('player_roster')
      .select(
        'rank_name,rarity,xp_level,active_ability_level,passive_ability_level'
      )
      .or(
        `user_id.eq.${player.userId},player_mapping_id.eq.${player.mappingId}`
      )
    if (strict && error) throw new Error('Achievement roster read failed')
    return (data ?? []) as RosterRow[]
  }

  if (player.userId) {
    const { data, error } = await supabase
      .from('player_roster')
      .select(
        'rank_name,rarity,xp_level,active_ability_level,passive_ability_level'
      )
      .eq('user_id', player.userId)
    if (strict && error) throw new Error('Achievement roster read failed')
    return (data ?? []) as RosterRow[]
  }

  if (player.mappingId) {
    const { data, error } = await supabase
      .from('player_roster')
      .select(
        'rank_name,rarity,xp_level,active_ability_level,passive_ability_level'
      )
      .eq('player_mapping_id', player.mappingId)
    if (strict && error) throw new Error('Achievement roster read failed')
    return (data ?? []) as RosterRow[]
  }

  return []
}

async function calculateRaidStats(rows: BattleRow[]) {
  const now = Date.now()
  let batch = null
  if (rows.length >= 256 && rows.length <= 1_000_000) {
    try {
      if (await initNodeSolver()) batch = plannerBatch('achievement_stats')
    } catch {
      /* Keep the optional solver independent of achievement writes. */
    }
  }
  return raidHistory(rows, now, batch)
}

function calculateRosterStats(
  player: AchievementPlayerContext,
  rosterRows: RosterRow[]
): AchievementStats {
  let diamondUnitCount = 0
  let legendaryUnitCount = 0
  let maxAbilityLevel = 0

  for (const row of rosterRows) {
    const rank = (row.rank_name ?? '').toLowerCase()
    const rarity = (row.rarity ?? '').toLowerCase()

    if (rank.includes('diamond')) diamondUnitCount += 1
    if (rarity === 'legendary' || rarity === 'mythic') {
      legendaryUnitCount += 1
    }

    maxAbilityLevel = Math.max(
      maxAbilityLevel,
      toNumber(row.active_ability_level),
      toNumber(row.passive_ability_level)
    )
  }

  const hasApiKey = Boolean(player.tacticusApiKeyEncrypted)
  const hasDiscord = Boolean(player.discordUserId)
  const hasShareUrl = Boolean(player.tacticusShareUrl)
  const hasTimezone = Boolean(player.timezone)
  const hasBossPrefs = Boolean(player.primaryBoss || player.secondaryBoss)
  const hasMetaTeams = Boolean(
    player.primaryTeam || player.secondaryTeam || player.tertiaryTeam
  )
  const isAppAdmin = Boolean(player.isAppAdmin)
  const linkedAccountCount = [
    hasApiKey,
    hasDiscord,
    hasShareUrl,
    hasTimezone,
    hasBossPrefs,
    hasMetaTeams
  ].filter(Boolean).length
  const appBasicsCompleted =
    linkedAccountCount + (rosterRows.length > 0 ? 1 : 0)

  return {
    rosterPower: toNumber(player.playerPower),
    playerLevel: toNumber(player.playerLevel),
    rosterUnitCount: rosterRows.length,
    diamondUnitCount,
    legendaryUnitCount,
    maxAbilityLevel,
    linkedAccountCount,
    appBasicsCompleted,
    hasApiKey,
    hasDiscord,
    hasShareUrl,
    hasTimezone,
    hasBossPrefs,
    hasMetaTeams,
    isAppAdmin
  }
}

function addAward(
  stats: AchievementStats,
  metric: keyof Pick<
    Required<AchievementStats>,
    | 'votlwGoldMedals'
    | 'votlwSilverMedals'
    | 'votlwBronzeMedals'
    | 'votlwMostDamageAwards'
    | 'votlwSideBossWins'
    | 'votlwBiggestHitAwards'
  >,
  amount = 1
) {
  const current = typeof stats[metric] === 'number' ? Number(stats[metric]) : 0
  stats[metric] = current + amount
}

function awardMatches(
  award: VotlwAwardPayload | null | undefined,
  playerName: string
): boolean {
  return normalizeName(award?.player) === playerName
}

async function calculateVotlwStats(
  supabase: TypedSupabaseClient,
  player: AchievementPlayerContext,
  seasons: string[],
  strict = false
): Promise<AchievementStats> {
  const playerName = normalizeName(player.displayName)
  if (!player.guildCode || !playerName || seasons.length === 0) {
    return {}
  }

  const stats: AchievementStats = {
    votlwGoldMedals: 0,
    votlwSilverMedals: 0,
    votlwBronzeMedals: 0,
    votlwMostDamageAwards: 0,
    votlwSideBossWins: 0,
    votlwBiggestHitAwards: 0,
    votlwTopKillerAwards: 0,
    votlwBestBomberAwards: 0,
    votlwPoints: 0
  }

  for (const season of seasons) {
    const { data, error } = await supabase.rpc('get_votlw_set_winners', {
      p_guild_code: player.guildCode,
      p_season: season,
      p_cluster_code: player.clusterCode ?? undefined
    })
    if (strict && error) throw new Error('Achievement award calculation failed')

    const rows = Array.isArray(data) ? (data as VotlwSetWinnerRow[]) : []
    for (const row of rows) {
      if (awardMatches(row.gold, playerName)) addAward(stats, 'votlwGoldMedals')
      if (awardMatches(row.silver, playerName)) {
        addAward(stats, 'votlwSilverMedals')
      }
      if (awardMatches(row.bronze, playerName)) {
        addAward(stats, 'votlwBronzeMedals')
      }
      if (awardMatches(row.mostDamage, playerName)) {
        addAward(stats, 'votlwMostDamageAwards')
      }
      if (awardMatches(row.sideBoss1, playerName)) {
        addAward(stats, 'votlwSideBossWins')
      }
      if (awardMatches(row.sideBoss2, playerName)) {
        addAward(stats, 'votlwSideBossWins')
      }
      if (awardMatches(row.biggestHit, playerName)) {
        addAward(stats, 'votlwBiggestHitAwards')
      }
    }
  }

  const { data: winnerRows, error: winnerError } = await supabase
    .from('votlw_winners')
    .select('kill_bonus_points,bomb_bonus_points,winner_name')
    .eq('guild_code', player.guildCode)
    .in('season', seasons)
  if (strict && winnerError) throw new Error('Achievement award read failed')

  for (const row of winnerRows ?? []) {
    if (normalizeName(row.winner_name) !== playerName) continue
    if (toNumber(row.kill_bonus_points) > 0) {
      stats.votlwTopKillerAwards =
        getAchievementMetricValue(stats, 'votlwTopKillerAwards') + 1
    }
    if (toNumber(row.bomb_bonus_points) > 0) {
      stats.votlwBestBomberAwards =
        getAchievementMetricValue(stats, 'votlwBestBomberAwards') + 1
    }
  }

  stats.votlwPoints =
    getAchievementMetricValue(stats, 'votlwGoldMedals') * 3 +
    getAchievementMetricValue(stats, 'votlwSilverMedals') * 2 +
    getAchievementMetricValue(stats, 'votlwBronzeMedals') +
    getAchievementMetricValue(stats, 'votlwMostDamageAwards') +
    getAchievementMetricValue(stats, 'votlwSideBossWins') * 2 +
    getAchievementMetricValue(stats, 'votlwBiggestHitAwards') +
    getAchievementMetricValue(stats, 'votlwTopKillerAwards') * 3 +
    getAchievementMetricValue(stats, 'votlwBestBomberAwards') * 0.5

  return stats
}

function unlockedValue(
  stats: AchievementStats,
  definition: AchievementDefinition
): Record<string, unknown> {
  const current = getAchievementMetricValue(stats, definition.metric)
  return {
    metric: definition.metric,
    metricLabel: definition.metricLabel,
    current,
    threshold: definition.threshold ?? 1,
    category: definition.category
  }
}

export async function getAchievementEvaluation(
  supabase: TypedSupabaseClient,
  playerId: string,
  context?: Partial<AchievementPlayerContext>,
  options: AchievementEvaluationOptions = {}
): Promise<AchievementEvaluation> {
  const player = await resolvePlayerContext(
    supabase,
    playerId,
    context,
    options.strict
  )
  const resolvedPlayerId = player?.playerId ?? playerId
  const includeVotlwAwards = options.includeVotlwAwards ?? true

  const [raidRes, warsRes, rosterRows] = await Promise.all([
    supabase
      .from('EOT_GR_data')
      .select(
        'encounterType,encounterId,encounterIndex,damageDealt,damageType,maxHp,remainingHp,Season,startedOn,completedOn'
      )
      .eq('userId', resolvedPlayerId)
      .order('startedOn', { ascending: false }),

    supabase
      .from('guild_war_player_attempts')
      .select('war_id')
      .eq('player_id', resolvedPlayerId),

    player
      ? fetchRosterRows(supabase, player, options.strict)
      : Promise.resolve([])
  ])
  if (options.strict && (raidRes.error || warsRes.error))
    throw new Error('Achievement activity read failed')

  const raidRows: BattleRow[] = raidRes.data ?? []
  const { stats: raidStats, seasons } = await calculateRaidStats(raidRows)
  const rosterStats = player ? calculateRosterStats(player, rosterRows) : {}

  const votlwStats =
    includeVotlwAwards && player
      ? await calculateVotlwStats(
          supabase,
          player,
          Array.from(seasons.keys()),
          options.strict
        )
      : {}

  const warSet = new Set((warsRes.data ?? []).map((row) => row.war_id))
  const stats: AchievementStats = {
    ...raidStats,
    ...rosterStats,
    ...votlwStats,
    guildWarCount: warSet.size
  }

  const unlocked = ACHIEVEMENT_CATALOG.filter((definition) =>
    isAchievementUnlocked(definition, stats)
  ).map((definition) => ({
    achievement_key: definition.key,
    value: unlockedValue(stats, definition)
  }))

  return { unlocked, stats, player }
}

export async function evaluateAchievements(
  supabase: TypedSupabaseClient,
  playerId: string,
  context?: Partial<AchievementPlayerContext>,
  options?: AchievementEvaluationOptions
): Promise<UnlockedAchievement[]> {
  const evaluation = await getAchievementEvaluation(
    supabase,
    playerId,
    context,
    options
  )
  return evaluation.unlocked
}

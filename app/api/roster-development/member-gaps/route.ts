import {
  type PrimarySource,
  readScoringConfig
} from '@/app/lib/roster-development/scoring-config'
import { plannerBatch } from '@tacticus/solver-core/wasmLoader'
import { initNodeSolver } from '@/app/lib/boss-assignments/init-node-solver'
import { memberGapBatch } from '@/app/lib/roster-development/member-gap-batch'
import { NextRequest, NextResponse } from 'next/server'
import { db, serviceDb } from '@/app/lib/db'
import { CURRENT_USER_PLAYER_MAPPING } from '@/app/lib/player-mapping-relations'
import { getPlayerApiKey } from '@tacticus/app-core/api-key-helper'
import { completeRows } from '@/app/lib/analytics/complete-rows'
import {
  buildHeroCatalog,
  HERO_MAPPINGS_SELECT
} from '@/app/lib/catalogs/heroes'
import {
  memberRoster,
  scoreRosterAgainstThresholds
} from '@/app/lib/roster-development/member-roster'
import {
  resolveMachinesOfWar,
  tacticusAPI
} from '@/app/lib/api/tacticus-client'
import { createComponentLogger } from '@/app/lib/logging'
const logger = createComponentLogger('api.roster-development.member-gaps')
import { checkFeatureAccess } from '@/app/lib/services/feature-release-service'
import { withErrorHandler } from '@/app/lib/middleware/errorHandler'
import { Errors, rethrowIfAppError } from '@/app/lib/errors/AppError'
import { requireSessionUser } from '@/app/lib/api/session-user'
import { isOfficerLeaderOrAdminRole } from '@/app/lib/auth/role-predicates'
import {
  fetchPlaybookRequirements,
  scoreRosterAgainstPlaybook,
  fetchGlobalThresholds,
  type GlobalThreshold,
  type RosterStrengthScore
} from '@/app/lib/services/strength-precedence'
import type { HeroRequirement } from '@/app/lib/meta/roster-strength'
import { parseTeamComposition } from '@/app/lib/roster-development/analysis'
import { getBossPerformance } from '@/app/lib/data/boss-performance'
import type { TypedSupabaseClient } from '@tacticus/app-core/types'
import {
  guildRosterQuery,
  type GuildRosterApiKeyRow
} from '@/app/lib/data/guild-roster'

export const dynamic = 'force-dynamic'

const MAIN_ENCOUNTER_FILTER = 'encounter_index.is.null,encounter_index.eq.0'
const MIN_META_ATTACK_COUNT = 30
// Runaway guard on sequential live lookups (guilds cap at 30 members).
const MAX_MEMBER_GAP_LIVE_LOOKUPS = 40

type ScoreStatus = 'optimal' | 'strong' | 'suitable' | 'weak'

type MemberStatus = ScoreStatus | 'no-roster' | 'no-requirements'

type ScoreSource =
  | 'playbook_guild'
  | 'playbook_cluster'
  | 'playbook_global'
  | 'global_thresholds'

interface TargetScore {
  target_id: string
  target_name: string
  score: number
  status: ScoreStatus
  coach_highlight: boolean
  source: ScoreSource
  details: RosterStrengthScore | null
}

interface MemberGapData {
  player_id: string
  display_name: string
  has_roster: boolean
  has_api_key: boolean
  roster_count: number
  machine_count: number
  lookup_limited: boolean
  overall_score: number | null
  performance_vs_guild_avg: number | null
  status: MemberStatus
  target_scores: TargetScore[]
}

interface MemberGapsResponse {
  guild_code: string
  season: string
  members: MemberGapData[]
  targets_analyzed: Array<{ target_id: string; target_name: string }>
  targets_label: string
  coach_mode: boolean
  active_source: PrimarySource | null
  performance_unavailable: boolean
  benchmark_stage: string | null
  tiers: { optimal: number; strong: number; suitable: number }
}

type ScoringTarget = {
  id: string
  name: string
  source: ScoreSource
  hero_requirements?: HeroRequirement[]
  hero_names?: string[]
}

const DEFAULT_SOURCE_ORDER: PrimarySource[] = ['playbook', 'global_thresholds']

const resolveRarityFromRaritySet = (raritySet: string | null) => {
  if (!raritySet) return null
  const prefix = raritySet.trim().toUpperCase().charAt(0)
  if (prefix === 'M') return 'Mythic'
  if (prefix === 'L') return 'Legendary'
  return null
}

const buildSourceOrder = (primary: PrimarySource) => [
  primary,
  ...DEFAULT_SOURCE_ORDER.filter((source) => source !== primary)
]

const resolveStatus = (
  score: number,
  tiers: { optimal: number; strong: number; suitable: number }
): ScoreStatus => {
  if (score >= tiers.optimal) return 'optimal'
  if (score >= tiers.strong) return 'strong'
  if (score >= tiers.suitable) return 'suitable'
  return 'weak'
}

const resolveCoachHighlight = (
  score: number,
  tiers: { optimal: number; strong: number },
  coachMode: boolean
) => coachMode && score < tiers.optimal && score >= tiers.strong

const fetchPlaybookTargets = async (
  supabase: TypedSupabaseClient,
  guildCode: string,
  clusterCode: string | null
) => {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const supabaseAny = supabase as any
  const orClauses = [`guild_code.eq.${guildCode}`]
  if (clusterCode) {
    orClauses.push(`and(guild_code.is.null,cluster_code.eq.${clusterCode})`)
  }
  orClauses.push('and(guild_code.is.null,cluster_code.is.null)')

  const { data: bossRows, error } = await supabaseAny
    .from('boss_playbook_team_requirements')
    .select('boss_id')
    .or(orClauses.join(','))

  if (error || !bossRows) {
    logger.warn({ error }, 'Failed to load playbook boss list')
    return [] as ScoringTarget[]
  }

  const bossRowsTyped = bossRows as Array<{ boss_id: string | null }>
  const bossIds = Array.from(
    new Set(
      bossRowsTyped
        .map((row) => row.boss_id)
        .filter((id): id is string => Boolean(id))
    )
  )
  if (bossIds.length === 0) return []

  const { data: bossNames } = await supabaseAny
    .from('boss_encounter_config')
    .select('boss_id, display_name')
    .in('boss_id', bossIds)

  const bossNameMap = new Map<string, string>()
  ;(
    (bossNames as Array<{ boss_id: string; display_name: string }>) || []
  ).forEach((row) => bossNameMap.set(row.boss_id, row.display_name))

  const targets: ScoringTarget[] = []

  for (const bossId of bossIds) {
    const requirement = await fetchPlaybookRequirements(
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      supabase as any,
      bossId,
      null,
      guildCode,
      clusterCode
    )

    if (
      !requirement?.hero_requirements ||
      requirement.hero_requirements.length === 0
    ) {
      continue
    }

    const source: ScoreSource =
      requirement.tier === 'guild'
        ? 'playbook_guild'
        : requirement.tier === 'cluster'
          ? 'playbook_cluster'
          : 'playbook_global'

    targets.push({
      id: bossId,
      name: bossNameMap.get(bossId) || bossId,
      source,
      hero_requirements: requirement.hero_requirements
    })
  }

  return targets
}

const fetchGlobalThresholdTargets = async (
  supabase: TypedSupabaseClient,
  raritySet: string | null,
  season: string
) => {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const supabaseAny = supabase as any
  const rarity = resolveRarityFromRaritySet(raritySet)
  if (!rarity || !raritySet) {
    return {
      targets: [] as ScoringTarget[],
      thresholds: [] as GlobalThreshold[]
    }
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const thresholds = await fetchGlobalThresholds(supabase as any, rarity)
  if (thresholds.length === 0) {
    return { targets: [] as ScoringTarget[], thresholds }
  }

  let metaRows: Array<{ boss_type: string; team_composition: string | null }>
  try {
    metaRows = await completeRows(
      (from, to) =>
        supabase
          .from('meta_atlas_data')
          .select(
            'team_hash,boss_type,team_composition,damage_p90,attack_count,encounter_index,rarity,set_num',
            { count: 'exact' }
          )
          .eq('rarity_set', raritySet)
          .eq('season', season)
          .or(MAIN_ENCOUNTER_FILTER)
          .not('team_composition', 'is', null)
          .gte('attack_count', MIN_META_ATTACK_COUNT)
          .order('damage_p90', { ascending: false, nullsFirst: false })
          .order('team_hash')
          .order('boss_type')
          .order('encounter_index')
          .order('rarity')
          .order('set_num')
          .range(from, to),
      (row) =>
        JSON.stringify([
          row.team_hash,
          row.boss_type,
          row.encounter_index,
          row.rarity,
          row.set_num
        ])
    )
  } catch {
    throw Errors.fromResponse(503, {
      error: 'The full set of benchmark targets is unavailable.'
    })
  }
  if (!metaRows.length) return { targets: [] as ScoringTarget[], thresholds }

  const bossMap = new Map<string, { team_composition: string }>()
  for (const row of metaRows as Array<{
    boss_type: string
    team_composition: string | null
  }>) {
    if (!row.boss_type || !row.team_composition) continue
    if (!bossMap.has(row.boss_type)) {
      bossMap.set(row.boss_type, { team_composition: row.team_composition })
    }
  }

  const bossTypes = Array.from(bossMap.keys())
  const { data: bossNames } = await supabaseAny
    .from('boss_mapping')
    .select('boss_type, boss_name')
    .in('boss_type', bossTypes)
    .eq('encounter_index', 0)

  const bossNameMap = new Map<string, string>()
  ;(
    (bossNames as Array<{ boss_type: string; boss_name: string }>) || []
  ).forEach((row) => bossNameMap.set(row.boss_type, row.boss_name))

  const targets: ScoringTarget[] = []
  for (const [bossType, info] of bossMap.entries()) {
    const parsed = parseTeamComposition(info.team_composition || '')
    if (parsed.units.length === 0) continue
    targets.push({
      id: bossType,
      name: bossNameMap.get(bossType) || bossType,
      source: 'global_thresholds',
      hero_names: parsed.units
    })
  }

  return { targets, thresholds }
}

const buildPerformanceMap = (
  data: Record<string, Array<{ player_vs_guild_avg: number }>> | null
) => {
  const normalized = new Map<string, Array<{ player_vs_guild_avg: number }>>()
  Object.entries(data || {}).forEach(([name, entries]) => {
    const key = name.trim().toLowerCase()
    if (!key) return
    normalized.set(key, entries)
  })
  return normalized
}

export const GET = withErrorHandler(async (request: NextRequest) => {
  try {
    const supabase = await db()
    const user = await requireSessionUser(supabase, () =>
      Errors.fromResponse(401, { error: 'Authentication required' })
    )

    const access = await checkFeatureAccess(user.id, 'roster_development')
    if (!access.has_access) {
      throw Errors.fromResponse(403, {
        error: 'Roster development access required'
      })
    }

    const { data: profile, error: profileError } = await supabase
      .from(CURRENT_USER_PLAYER_MAPPING)
      .select('guild_code, cluster_code, role')
      .eq('user_id', user.id)
      .eq('is_current', true)
      .single()

    if (profileError || !profile?.guild_code) {
      throw Errors.fromResponse(403, {
        error: 'Profile not found or access denied'
      })
    }

    if (!isOfficerLeaderOrAdminRole(profile.role)) {
      throw Errors.fromResponse(403, { error: 'Insufficient permissions' })
    }

    const searchParams = request.nextUrl.searchParams
    const coachMode = searchParams.get('coach_mode') === 'true'
    const requestedSeason = searchParams.get('season')?.trim()

    const serviceClient = serviceDb()

    const { data: seasonData } = requestedSeason
      ? { data: requestedSeason }
      : await serviceClient.rpc('get_latest_season')
    if (typeof seasonData !== 'string' || !seasonData.trim())
      throw Errors.fromResponse(503, { error: 'Season unavailable.' })
    const season = seasonData.trim()

    const { config } = await readScoringConfig(
      serviceClient,
      profile.guild_code,
      true
    )
    const scoringConfig = {
      ...config,
      tiers: {
        optimal: config.tier_optimal_pct,
        strong: config.tier_strong_pct,
        suitable: config.tier_suitable_pct
      }
    }

    const sourceOrder = buildSourceOrder(scoringConfig.primary_source)

    let targets: ScoringTarget[] = []
    let activeSource: PrimarySource | null = null
    let targetsLabel = 'Targets'
    let globalThresholds: GlobalThreshold[] = []

    for (const source of sourceOrder) {
      if (source === 'playbook') {
        const playbookTargets = await fetchPlaybookTargets(
          serviceClient,
          profile.guild_code,
          profile.cluster_code ?? null
        )
        if (playbookTargets.length > 0) {
          targets = playbookTargets
          activeSource = source
          targetsLabel = 'Boss Targets'
          break
        }
      }

      if (source === 'global_thresholds') {
        const globalTargets = await fetchGlobalThresholdTargets(
          serviceClient,
          scoringConfig.strength_target_rarity_set ?? null,
          season
        )
        if (
          globalTargets.targets.length > 0 &&
          globalTargets.thresholds.length > 0
        ) {
          targets = globalTargets.targets
          globalThresholds = globalTargets.thresholds
          activeSource = source
          targetsLabel = 'Boss Targets'
          break
        }
      }
    }

    const { data: members, error: membersError } =
      await guildRosterQuery<GuildRosterApiKeyRow>(
        serviceClient,
        profile.guild_code,
        'player_id, display_name, tacticus_api_key_encrypted, api_key_is_valid'
      ).order('display_name')

    if (membersError || !members) {
      logger.error(
        { error: membersError },
        'Member gaps: failed to load guild members'
      )
      throw Errors.fromResponse(500, { error: 'Failed to load guild members' })
    }

    const requiredNames = Array.from(
      new Set(
        targets.flatMap(
          (target) =>
            target.hero_names ??
            target.hero_requirements?.map((item) => item.hero_name) ??
            []
        )
      )
    )
    const heroSample = members.some(
      (member) =>
        member.tacticus_api_key_encrypted && member.api_key_is_valid !== false
    )
      ? await serviceClient.from('hero_mappings').select(HERO_MAPPINGS_SELECT)
      : { data: [], error: null }
    if (heroSample.error || !heroSample.data)
      throw Errors.fromResponse(503, { error: 'Unit names are unavailable.' })
    const catalog = buildHeroCatalog(heroSample.data)
    const nameCounts = new Map<string, number>()
    for (const member of members) {
      const name = member.display_name?.trim().toLowerCase()
      if (name) nameCounts.set(name, (nameCounts.get(name) ?? 0) + 1)
    }
    let performanceUnavailable = false
    let performanceMap = new Map<
      string,
      Array<{ player_vs_guild_avg: number }>
    >()
    try {
      const performanceData = await getBossPerformance(
        profile.guild_code,
        season,
        { measuredOnly: true }
      )
      performanceMap = buildPerformanceMap(performanceData)
    } catch (error) {
      performanceUnavailable = true
      logger.warn({ error }, 'Member gaps: boss performance unavailable')
    }

    const memberGaps: MemberGapData[] = []
    const pending: {
      row: MemberGapData
      roster: ReturnType<typeof memberRoster>['lookup']
    }[] = []
    let liveLookupsUsed = 0

    for (const member of members) {
      const hasApiKey = !!(
        member.tacticus_api_key_encrypted && member.api_key_is_valid !== false
      )

      let snapshot: ReturnType<typeof memberRoster> | null = null
      const underLiveLookupCap = liveLookupsUsed < MAX_MEMBER_GAP_LIVE_LOOKUPS
      if (hasApiKey && underLiveLookupCap) {
        try {
          liveLookupsUsed++
          const apiKey = await getPlayerApiKey(member)
          const player = apiKey ? await tacticusAPI.getPlayer(apiKey) : null
          if (player)
            snapshot = memberRoster(
              player.units ?? [],
              resolveMachinesOfWar(player),
              requiredNames,
              catalog
            )
        } catch {
          logger.warn('Member gaps: a roster was unavailable')
        }
      }
      const rosterCount = snapshot?.heroCount ?? 0
      const machineCount = snapshot?.machineCount ?? 0
      const hasRoster = rosterCount + machineCount > 0
      const name = member.display_name?.trim().toLowerCase()
      const performanceEntries =
        name && nameCounts.get(name) === 1
          ? performanceMap.get(name)
          : undefined
      const performanceAvg =
        performanceEntries && performanceEntries.length > 0
          ? Math.round(
              performanceEntries.reduce(
                (sum, entry) => sum + entry.player_vs_guild_avg,
                0
              ) / performanceEntries.length
            )
          : null
      const profileRow = {
        player_id: member.player_id,
        display_name: member.display_name || 'Unknown',
        has_roster: hasRoster,
        has_api_key: hasApiKey,
        roster_count: rosterCount,
        machine_count: machineCount,
        lookup_limited: hasApiKey && !underLiveLookupCap,
        performance_vs_guild_avg: performanceAvg
      }
      const row: MemberGapData = {
        ...profileRow,
        overall_score: null,
        status: targets.length && !hasRoster ? 'no-roster' : 'no-requirements',
        target_scores: []
      }
      memberGaps.push(row)
      if (targets.length && hasRoster && snapshot)
        pending.push({ row, roster: snapshot.lookup })
    }

    const scores = await memberGapBatch(
      pending.map((p) => p.roster),
      targets,
      globalThresholds,
      async () =>
        (await initNodeSolver()) ? plannerBatch('member_gaps') : null
    )
    for (const [i, { row, roster }] of pending.entries()) {
      const targetScores = row.target_scores
      let totalScore = 0
      let scoreCount = 0

      for (const [j, target] of targets.entries()) {
        let score: RosterStrengthScore | null = scores?.[i]?.[j] ?? null

        if (!score && target.hero_requirements) {
          score = scoreRosterAgainstPlaybook(roster, target.hero_requirements)
        } else if (!score && target.hero_names) {
          score = scoreRosterAgainstThresholds(
            roster,
            target.hero_names,
            globalThresholds
          )
        }

        if (!score) {
          continue
        }

        const status = resolveStatus(score.percentage, scoringConfig.tiers)
        const coachHighlight = resolveCoachHighlight(
          score.percentage,
          scoringConfig.tiers,
          coachMode
        )

        targetScores.push({
          target_id: target.id,
          target_name: target.name,
          score: score.percentage,
          status,
          coach_highlight: coachHighlight,
          source: target.source,
          details: score
        })

        totalScore += score.percentage
        scoreCount++
      }

      const overallScore =
        scoreCount > 0 ? Math.round(totalScore / scoreCount) : null
      const overallStatus =
        overallScore === null
          ? 'no-requirements'
          : resolveStatus(overallScore, scoringConfig.tiers)

      row.overall_score = overallScore
      row.status = overallStatus
    }

    memberGaps.sort((a, b) => {
      if (a.status === 'no-roster' && b.status !== 'no-roster') return 1
      if (a.status !== 'no-roster' && b.status === 'no-roster') return -1
      if (a.overall_score === null && b.overall_score !== null) return 1
      if (a.overall_score !== null && b.overall_score === null) return -1
      if (a.overall_score !== null && b.overall_score !== null) {
        return a.overall_score - b.overall_score
      }
      return (a.display_name || '').localeCompare(b.display_name || '')
    })

    const response: MemberGapsResponse = {
      guild_code: profile.guild_code,
      season,
      members: memberGaps,
      targets_analyzed: targets.map((target) => ({
        target_id: target.id,
        target_name: target.name
      })),
      targets_label: targetsLabel,
      coach_mode: coachMode,
      active_source: activeSource,
      performance_unavailable: performanceUnavailable,
      benchmark_stage:
        activeSource === 'global_thresholds'
          ? scoringConfig.strength_target_rarity_set
          : null,
      tiers: scoringConfig.tiers
    }

    return NextResponse.json(response)
  } catch (error) {
    rethrowIfAppError(error)
    logger.error({ error }, 'Member gap analysis error')
    throw Errors.fromResponse(500, {
      error: 'Failed to generate member gap analysis'
    })
  }
})

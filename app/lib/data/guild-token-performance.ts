import { guildRosterQuery } from '@/app/lib/data/guild-roster'

import { db } from '@/app/lib/db'
import { buildBattleRowsQuery } from '@/app/lib/data/battle-rows'
import { getAllBossHp, lookupBossHpByName } from '@/app/lib/data/boss-hp'
import {
  getPrimeBossMaxHp,
  type BossHpData
} from '@/app/lib/boss-assignments/season-planner/boss-hp'
import {
  computePerformanceScoreAggregate,
  resolveExpectedTokens
} from '@/app/lib/boss-assignments/performance-score'
import { buildPerLoopEntries } from '@/app/lib/boss-assignments/token-performance-loop'
import { performanceTotals } from '@/app/lib/boss-assignments/token-performance-batch'
import {
  guildPerformanceBatch,
  type PerformanceBaseline
} from '@/app/lib/boss-assignments/guild-performance-batch'
import { fallbackPerformance } from '@/app/lib/boss-assignments/token-performance-fallback'
import { isSweepRow } from '@/app/lib/calculations/utils/sweep-helpers'
import {
  selectSeasonScoped,
  LEGACY_SEASON
} from '@/app/lib/boss-assignments/target-token-season'
import { getSeasonPosition } from '@/app/lib/loki/season-configs'
import { normalizeDisplayName } from '@/app/lib/utils/normalize'
import type { TokenPerformanceData } from '@/app/lib/boss-assignments/token-performance-types'
import type { Database } from '@tacticus/app-core/types'
import { createComponentLogger } from '@/app/lib/logging'
const logger = createComponentLogger('lib.data.guild-token-performance')

export type DamageRow = Pick<
  Database['public']['Tables']['EOT_GR_data']['Row'],
  | 'displayName'
  | 'userId'
  | 'Name'
  | 'set'
  | 'damageDealt'
  | 'remainingHp'
  | 'maxHp'
  | 'Season'
  | 'rarity'
  | 'loopIndex'
> & {
  encounterId?: number | null
}

type SeasonRow = Pick<
  Database['public']['Tables']['EOT_GR_data']['Row'],
  'Name' | 'Season'
>

interface BossHpDataShape {
  byBossName?: Record<string, number>
  /** Fallback only when a prime's own `maxHp` rows are unusable. */
  primes?: Record<string, number>
}

type TokenPerformanceCompareMode = 'guild' | 'cluster'
type TokenPerformanceRarity = 'Legendary' | 'Mythic'

export interface GuildTokenPerformanceOptions {
  seasonOverride?: string | null
  compareMode?: TokenPerformanceCompareMode
  clusterCode?: string | null
  rarities?: TokenPerformanceRarity[]
  includePerLoop?: boolean
  includeHistoricalPlayers?: boolean
  includePrimes?: boolean
  /** Use when an empty result and an unavailable read have different UI states. */
  throwOnReadFailure?: boolean
  /**
   * `undefined` → self-fetch; `null`/`[]` → empty. Not checked against `guildCode`;
   * the API route never passes it, so that path stays RLS-bound.
   */
  prefetched?: {
    damageData?: DamageRow[] | null
    mostRecentSeasonPerBoss?: Record<string, string>
    bossHpData?: BossHpDataShape
    activeCurrentPlayers?: Set<string>
    officerTargetsByBossKey?: Record<string, number>
  }
}

interface BossAgg {
  bossKey: string
  rarity: 'Legendary' | 'Mythic'
  set: number
  encounterId: number
  bossHp: number
  totalDamage: number
  totalAttacks: number
}

function referenceBaselines(bossAggByKey: Map<string, BossAgg>) {
  const results = new Map<string, PerformanceBaseline>()
  const cohortAccum = new Map<
    string,
    { tokenSum: number; bossCount: number; attackCount: number }
  >()

  bossAggByKey.forEach((agg) => {
    const baseline: PerformanceBaseline = {
      bossHp: agg.bossHp,
      encounterId: agg.encounterId,
      perBossTokens: null,
      perBossSampleCount: 0,
      guildCohort: null
    }
    results.set(agg.bossKey, baseline)
    if (agg.totalAttacks <= 0 || agg.totalDamage <= 0) return
    const guildAvgDamage = agg.totalDamage / agg.totalAttacks
    const expectedTokens = agg.bossHp / guildAvgDamage
    if (!Number.isFinite(expectedTokens) || expectedTokens <= 0) return

    baseline.perBossTokens = expectedTokens
    baseline.perBossSampleCount = agg.totalAttacks
    // Encounter-scoped: primes have far lower HP than their main.
    const cohortKey = `${agg.rarity}_${agg.set}_${agg.encounterId}`
    const existing = cohortAccum.get(cohortKey) ?? {
      tokenSum: 0,
      bossCount: 0,
      attackCount: 0
    }
    existing.tokenSum += expectedTokens
    existing.bossCount += 1
    existing.attackCount += agg.totalAttacks
    cohortAccum.set(cohortKey, existing)
  })

  results.forEach((baseline, bossKey) => {
    const match = bossKey.match(/_([ML])(\d+)$/)
    if (!match) return
    const value = cohortAccum.get(
      `${match[1] === 'M' ? 'Mythic' : 'Legendary'}_${parseInt(match[2]!, 10)}_${baseline.encounterId}`
    )
    if (value) {
      baseline.guildCohort = {
        meanTokensToKill: value.tokenSum / value.bossCount,
        sampleCount: value.attackCount
      }
    }
  })
  return results
}

export async function getGuildTokenPerformance(
  guildCode: string,
  options: GuildTokenPerformanceOptions = {}
): Promise<TokenPerformanceData> {
  const {
    seasonOverride = null,
    compareMode = 'guild',
    clusterCode = null,
    rarities,
    prefetched,
    includePerLoop = false,
    includeHistoricalPlayers = false,
    throwOnReadFailure = false,
    includePrimes = false
  } = options
  if (!guildCode) return {}
  const useCluster = compareMode === 'cluster' && !!clusterCode
  const effectiveRarities: TokenPerformanceRarity[] =
    !rarities || rarities.length === 0 ? ['Legendary', 'Mythic'] : rarities

  try {
    const needsSupabase =
      prefetched?.damageData === undefined ||
      (!includeHistoricalPlayers &&
        prefetched?.activeCurrentPlayers === undefined) ||
      prefetched?.mostRecentSeasonPerBoss === undefined
    const supabase = needsSupabase ? await db() : null

    const bossHpData: BossHpDataShape =
      prefetched?.bossHpData ?? (await getAllBossHp(guildCode))

    // is_active is deliberately ignored: it can drop current members with in-progress attacks.
    let activeCurrentPlayers = prefetched?.activeCurrentPlayers
    if (
      !includeHistoricalPlayers &&
      activeCurrentPlayers === undefined &&
      supabase
    ) {
      const { data: roster, error } = await guildRosterQuery(
        supabase,
        guildCode,
        'display_name'
      )
      if (throwOnReadFailure && (error || !roster))
        throw new Error('Unable to load the roster')
      const names = new Set<string>()
      ;(roster as { display_name?: string | null }[] | null)?.forEach((row) => {
        const normalized = normalizeDisplayName(row?.display_name)
        if (normalized) names.add(normalized)
      })
      activeCurrentPlayers = names
    }
    activeCurrentPlayers ??= new Set<string>()

    // `skip=false` drops "none available" sentinel rows.
    const targetSeason =
      seasonOverride ?? String(getSeasonPosition().seasonNumber)
    const officerTargetsByBossKey: Record<string, number> =
      prefetched?.officerTargetsByBossKey ?? {}
    if (prefetched?.officerTargetsByBossKey === undefined && supabase) {
      let targetsQuery = supabase
        .from('boss_target_tokens')
        .select(
          'boss_name, rarity, set, target_tokens, season_number, encounter_id'
        )
        .eq('guild_code', guildCode)
        .eq('skip', false)
        .in('season_number', [targetSeason, LEGACY_SEASON])
      targetsQuery = includePrimes
        ? targetsQuery.in('encounter_id', [0, 1, 2])
        : targetsQuery.eq('encounter_id', 0)
      const { data: targets, error } = await targetsQuery
      if (throwOnReadFailure && (error || !targets))
        throw new Error('Unable to load targets')
      const scopedTargets = selectSeasonScoped(
        (targets as Array<{
          boss_name: string
          rarity: string
          set: number
          target_tokens: number
          season_number: string | null
          encounter_id?: number
        }> | null) ?? [],
        targetSeason,
        (row) =>
          `${row.boss_name}_${row.rarity === 'Mythic' ? 'M' : 'L'}${row.set}_${row.encounter_id ?? 0}`
      )
      scopedTargets.forEach((row, key) => {
        if (!row.boss_name || !row.rarity || row.target_tokens <= 0) return
        officerTargetsByBossKey[key] = row.target_tokens
      })
    }

    let mostRecentSeasonPerBoss = prefetched?.mostRecentSeasonPerBoss
    if (!seasonOverride && !mostRecentSeasonPerBoss && supabase) {
      // Season is TEXT, so '99' would sort before '100'.
      let bossSeasonsQuery = supabase
        // .order('startedOn') is applied below; marker must sit above .from.
        // eot-gr-data-requires-order — verified false positive.
        .from('EOT_GR_data')
        .select('Name, Season')
        .eq('Guild', guildCode)
        .in('rarity', effectiveRarities)
        .not('Name', 'is', null)
      // Must mirror the damage queries or prime rows fail the season match.
      bossSeasonsQuery = includePrimes
        ? bossSeasonsQuery.in('encounterId', [0, 1, 2])
        : bossSeasonsQuery.eq('encounterId', 0)
      const { data: bossSeasons, error } = await bossSeasonsQuery.order(
        'startedOn',
        {
          ascending: false
        }
      )

      if (throwOnReadFailure && (error || !bossSeasons))
        throw new Error('Unable to load seasons')
      const computed: Record<string, string> = {}
      ;(bossSeasons as SeasonRow[] | null)?.forEach((row) => {
        if (row?.Name && row?.Season && !computed[row.Name]) {
          computed[row.Name] = row.Season
        }
      })
      mostRecentSeasonPerBoss = computed
    }
    mostRecentSeasonPerBoss ??= {}

    let damageData = prefetched?.damageData
    if (damageData === undefined && supabase) {
      const { data, error } = await buildBattleRowsQuery<DamageRow>(supabase, {
        select:
          'displayName, userId, Name, set, damageDealt, remainingHp, maxHp, Season, rarity, loopIndex, encounterId',
        scope: { guild: guildCode },
        rarities: effectiveRarities,
        encounters: includePrimes ? 'main-and-primes' : 'main',
        ...(seasonOverride ? { season: seasonOverride } : {})
      })
      if (throwOnReadFailure && error) throw new Error('Unable to load battles')
      damageData = data as DamageRow[] | null
    }

    if (throwOnReadFailure && damageData == null)
      throw new Error('Unable to load battles')
    let clusterDamageData: DamageRow[] | null = null
    if (useCluster && supabase) {
      const { data, error } = await buildBattleRowsQuery<DamageRow>(supabase, {
        select:
          'displayName, userId, Name, set, damageDealt, remainingHp, maxHp, Season, rarity, loopIndex, encounterId',
        scope: { cluster: clusterCode! },
        rarities: effectiveRarities,
        encounters: includePrimes ? 'main-and-primes' : 'main',
        ...(seasonOverride ? { season: seasonOverride } : {})
      })
      if (throwOnReadFailure && (error || !data))
        throw new Error('Unable to load comparison battles')
      clusterDamageData = data as DamageRow[] | null
    }

    const baselineDamageData: DamageRow[] | null | undefined = useCluster
      ? clusterDamageData
      : damageData
    if (!baselineDamageData?.length || !damageData?.length) return {}

    const matchesSeason = (
      row: DamageRow
    ): row is DamageRow & { Name: string } =>
      !!row.Name &&
      !!row.Season &&
      row.Season === (seasonOverride || mostRecentSeasonPerBoss[row.Name])

    const lookupBossHp = (name: string, bossKey: string): number =>
      lookupBossHpByName(name, bossKey, bossHpData?.byBossName ?? {})

    // Primes use the max observed `maxHp`, else the constants keyed by the paired main.
    const rowMaxHpByBossKey = new Map<string, number>()
    const mainBossNameByRaritySet = new Map<string, string>()
    const indexPrimeHp = () => {
      baselineDamageData.forEach((row) => {
        if (!matchesSeason(row)) return
        const rarity = row.rarity === 'Mythic' ? 'Mythic' : 'Legendary'
        const setNum = (row.set ?? 0) + 1
        const rarityPrefix = rarity === 'Mythic' ? 'M' : 'L'
        const bossKey = `${row.Name}_${rarityPrefix}${setNum}`
        const rowMaxHp = row.maxHp ?? 0
        if (rowMaxHp > (rowMaxHpByBossKey.get(bossKey) ?? 0)) {
          rowMaxHpByBossKey.set(bossKey, rowMaxHp)
        }
        if ((row.encounterId ?? 0) === 0) {
          mainBossNameByRaritySet.set(`${rarity}_${setNum}`, row.Name)
        }
      })
    }
    const primeHpFallbackData: BossHpData = {
      legendary: {},
      mythic: {},
      byBossName: {},
      primes: bossHpData?.primes ?? {}
    }
    let batch = await guildPerformanceBatch(
      baselineDamageData.length,
      damageData.length,
      lookupBossHp,
      (name, level, encounter) =>
        includePrimes
          ? (getPrimeBossMaxHp(primeHpFallbackData, name, level, encounter) ??
            0)
          : 0
    )
    if (!batch && includePrimes) indexPrimeHp()

    const bossAggByKey = new Map<string, BossAgg>()

    type Bucket = { index: number; perLoop: Map<number, number> }
    const playerBuckets = new Map<string, Map<string, Bucket>>()
    const bossKeys: string[] = []
    const groupLimits: [number, number][] = []
    const loopLimits: [number, number][] = []
    const rows = new Float64Array(damageData.length * 4)
    let offset = 0
    const playerMetaByKey = new Map<
      string,
      { playerId?: string; displayName: string }
    >()

    function recordBaseline(
      name: string,
      bossKey: string,
      rarity: TokenPerformanceRarity,
      setNum: number,
      encounterId: number,
      damage: number
    ) {
      const rarityPrefix = rarity === 'Mythic' ? 'M' : 'L'
      const existing = bossAggByKey.get(bossKey)
      if (existing?.encounterId === encounterId) {
        existing.totalDamage += damage
        existing.totalAttacks++
        return
      }
      let bossHpLookup: number
      if (encounterId === 0) {
        bossHpLookup = lookupBossHp(name, bossKey)
      } else {
        bossHpLookup = rowMaxHpByBossKey.get(bossKey) ?? 0
        if (bossHpLookup <= 0) {
          const mainName = mainBossNameByRaritySet.get(`${rarity}_${setNum}`)
          bossHpLookup = mainName
            ? (getPrimeBossMaxHp(
                primeHpFallbackData,
                mainName,
                `${rarityPrefix}${setNum}`,
                encounterId as 1 | 2
              ) ?? 0)
            : 0
        }
      }
      if (bossHpLookup <= 0) return

      let agg = existing
      if (!agg) {
        agg = {
          bossKey,
          rarity,
          set: setNum,
          encounterId,
          bossHp: bossHpLookup,
          totalDamage: 0,
          totalAttacks: 0
        }
        bossAggByKey.set(bossKey, agg)
      }
      agg.totalDamage += damage
      agg.totalAttacks += 1
    }

    const visit = (row: DamageRow, baseline: boolean, player: boolean) => {
      if (!includePrimes && (row.encounterId ?? 0) !== 0) return
      if (!matchesSeason(row)) return

      const damage = row.damageDealt ?? 0
      const sweep = isSweepRow(row)
      const rarity = row.rarity === 'Mythic' ? 'Mythic' : 'Legendary'
      const setNum = (row.set ?? 0) + 1
      const indexed =
        baseline && batch
          ? batch.add(
              row.Name,
              rarity,
              setNum,
              row.encounterId ?? 0,
              row.maxHp ?? 0,
              damage,
              sweep
            )
          : null
      const bossKey =
        indexed ?? `${row.Name}_${rarity === 'Mythic' ? 'M' : 'L'}${setNum}`
      if (baseline && !batch && !sweep)
        recordBaseline(
          row.Name,
          bossKey,
          rarity,
          setNum,
          row.encounterId ?? 0,
          damage
        )
      if (!player || !row.displayName) return
      const playerName = row.displayName
      const playerId =
        typeof row.userId === 'string' && row.userId.trim().length > 0
          ? row.userId.trim()
          : undefined
      const playerKey =
        includeHistoricalPlayers && playerId ? playerId : playerName
      if (!playerMetaByKey.has(playerKey)) {
        playerMetaByKey.set(playerKey, { playerId, displayName: playerName })
      }

      let bosses = playerBuckets.get(playerKey)
      if (!bosses) {
        bosses = new Map()
        playerBuckets.set(playerKey, bosses)
      }
      let bucket = bosses.get(bossKey)
      if (!bucket) {
        bucket = { index: bossKeys.length, perLoop: new Map() }
        bosses.set(bossKey, bucket)
        bossKeys.push(bossKey)
        groupLimits.push([0, 0])
      }
      groupLimits[bucket.index]![1]++
      if (!sweep) groupLimits[bucket.index]![0]++
      let loop = -1
      if (
        includePerLoop &&
        typeof row.loopIndex === 'number' &&
        Number.isFinite(row.loopIndex)
      ) {
        loop = bucket.perLoop.get(row.loopIndex) ?? loopLimits.length
        if (loop === loopLimits.length) {
          bucket.perLoop.set(row.loopIndex, loop)
          loopLimits.push([0, 0])
        }
        loopLimits[loop]![1]++
        if (!sweep) loopLimits[loop]![0]++
      }
      rows[offset++] = bucket.index
      rows[offset++] = loop
      rows[offset++] = damage
      rows[offset++] = Number(sweep)
    }

    // Guild comparisons share the same pass. Cluster rows only supply baselines.
    if (useCluster) baselineDamageData.forEach((row) => visit(row, true, false))
    damageData.forEach((row) => visit(row, !useCluster, true))
    if (!offset) return {}
    const players = rows.subarray(0, offset)
    const limits = groupLimits.concat(loopLimits)
    let reduced = batch?.reduce(players, bossKeys, limits)
    if (!reduced) {
      const retry = !!batch
      if (retry) {
        // Rebuild only the comparison side. Never double-count player hits
        // or try another WASM export after a bad result.
        batch = null
        if (includePrimes) indexPrimeHp()
        baselineDamageData.forEach((row) => visit(row, true, false))
      }
      if (!bossAggByKey.size) return {}
      const references = Float64Array.from(bossKeys, (key) => {
        const agg = bossAggByKey.get(key)
        return agg && agg.totalDamage > 0
          ? agg.totalDamage / agg.totalAttacks
          : 0
      })
      const totals = retry
        ? fallbackPerformance(players, references, loopLimits.length)
        : await performanceTotals(players, references, limits)
      reduced = { totals, baselines: referenceBaselines(bossAggByKey) }
    }

    const { totals, baselines } = reduced
    const targets = new Map<
      string,
      {
        bossHp: number
        encounterId: number
        resolved: ReturnType<typeof resolveExpectedTokens>
      }
    >()
    baselines.forEach(({ bossHp, encounterId, ...baseline }, key) => {
      const resolved = resolveExpectedTokens({
        ...baseline,
        officerTargetTokens:
          officerTargetsByBossKey[`${key}_${encounterId}`] ?? null
      })
      targets.set(key, { bossHp, encounterId, resolved })
    })
    const resultEntries: Array<[string, TokenPerformanceData[string]]> = []
    playerBuckets.forEach((bosses, playerKey) => {
      const playerMeta = playerMetaByKey.get(playerKey)
      const playerName = playerMeta?.displayName ?? playerKey
      if (
        !includeHistoricalPlayers &&
        !activeCurrentPlayers.has(normalizeDisplayName(playerName))
      ) {
        return
      }
      const playerEntries: Array<
        [string, TokenPerformanceData[string][string]]
      > = []

      bosses.forEach((bucket, bossKey) => {
        const data = {
          total: totals[bucket.index * 2]!,
          count: totals[bucket.index * 2 + 1]!
        }
        if (data.count <= 0) return
        const agg = targets.get(bossKey)
        if (!agg) return
        const { resolved } = agg

        const scored = computePerformanceScoreAggregate({
          actualDamage: data.total,
          tokensSpent: data.count,
          bossHp: agg.bossHp,
          expectedTokens: resolved.expectedTokens
        })

        const expectedDamage =
          resolved.expectedTokens !== null &&
          resolved.expectedTokens > 0 &&
          agg.bossHp > 0
            ? data.count * (agg.bossHp / resolved.expectedTokens)
            : null

        const entry: TokenPerformanceData[string][string] = {
          playerId: playerMeta?.playerId,
          displayName: playerName,
          encounterId: agg.encounterId,
          score: scored.score,
          tier: resolved.tier,
          tokensSpent: data.count,
          expectedTokens: resolved.expectedTokens,
          actualDamage: data.total,
          expectedDamage
        }

        if (bucket.perLoop.size) {
          const perLoop = buildPerLoopEntries(
            Array.from(bucket.perLoop, ([loop, index]) => {
              const i = (bossKeys.length + index) * 2
              return [loop, { total: totals[i]!, count: totals[i + 1]! }] as [
                number,
                { total: number; count: number }
              ]
            }),
            agg.bossHp,
            resolved.expectedTokens
          )
          if (perLoop) entry.perLoop = perLoop
        }

        playerEntries.push([bossKey, entry])
      })

      if (playerEntries.length > 0) {
        resultEntries.push([playerKey, Object.fromEntries(playerEntries)])
      }
    })

    // fromEntries defines names like "__proto__" as own data properties.
    return Object.fromEntries(resultEntries)
  } catch (err) {
    logger.error({ guildCode, error: err }, 'getGuildTokenPerformance failed')
    if (throwOnReadFailure) throw err
    return {}
  }
}

import { guildRosterQuery } from '@/app/lib/data/guild-roster'
/** Keys are "Main_{level}", "Prime1_{level}", "Prime2_{level}" so the heatmap can parse them. */

import { db } from '@/app/lib/db'
import { getAllBossHp, lookupBossHpByName } from '@/app/lib/data/boss-hp'
import { lookupPrimeBossHp } from '@/app/lib/data/prime-boss-hp'
import {
  computePerformanceScoreAggregate,
  resolveExpectedTokens
} from '@/app/lib/boss-assignments/performance-score'
import { buildPerLoopEntries } from '@/app/lib/boss-assignments/token-performance-loop'
import {
  selectSeasonScoped,
  isOfficerSkip,
  LEGACY_SEASON
} from '@/app/lib/boss-assignments/target-token-season'
import { getSkippedPrimeEncounters } from '@/app/lib/dashboard/skipped-primes'
import { normalizeDisplayName } from '@/app/lib/utils/normalize'
import { performanceTotals } from '@/app/lib/boss-assignments/token-performance-batch'
import { isSweepRow } from '@/app/lib/calculations/utils/sweep-helpers'
import {
  getSeasonConfigById,
  getSeasonConfigIdForOffset
} from '@/app/lib/loki/season-configs'
import type { TokenPerformanceData } from '@/app/lib/boss-assignments/token-performance-types'
import type { Database } from '@tacticus/app-core/types'
import { createComponentLogger } from '@/app/lib/logging'
const logger = createComponentLogger('lib.data.boss-level-token-performance')

type DamageRow = Pick<
  Database['public']['Tables']['EOT_GR_data']['Row'],
  | 'displayName'
  | 'Name'
  | 'set'
  | 'damageDealt'
  | 'remainingHp'
  | 'maxHp'
  | 'Season'
  | 'rarity'
  | 'encounterId'
  | 'loopIndex'
>

type TokenPerformanceEntry = TokenPerformanceData[string][string]

export function materializeBossLevelTokenPerformance(
  players: ReadonlyMap<string, ReadonlyMap<string, TokenPerformanceEntry>>
): TokenPerformanceData {
  return Object.fromEntries(
    Array.from(players, ([playerName, encounters]) => [
      playerName,
      Object.fromEntries(encounters)
    ])
  )
}

export interface BossLevelTokenPerformanceArgs {
  guildCode: string
  season: string
  bossName: string
  level: string
  includePerLoop?: boolean
}

function parseLevel(
  level: string
): { rarity: 'Legendary' | 'Mythic'; set: number } | null {
  const match = level.match(/^([LM])(\d+)$/)
  if (!match) return null
  const rarityPrefix = match[1]
  const setNumber = match[2]
  if (!rarityPrefix || !setNumber) return null
  return {
    rarity: rarityPrefix === 'M' ? 'Mythic' : 'Legendary',
    set: parseInt(setNumber, 10)
  }
}

const lookupBossHp = lookupBossHpByName

export async function getBossLevelTokenPerformance(
  args: BossLevelTokenPerformanceArgs
): Promise<TokenPerformanceData> {
  const { guildCode, season, bossName, level, includePerLoop = false } = args
  try {
    const supabase = await db()
    const levelParts = parseLevel(level)
    if (!supabase) {
      logger.warn(
        { guildCode, season, bossName, level },
        'getBossLevelTokenPerformance: no Supabase client'
      )
      return {}
    }
    if (!levelParts) {
      logger.warn(
        { guildCode, season, bossName, level },
        'getBossLevelTokenPerformance: invalid level format'
      )
      return {}
    }

    const setZeroIndexed = levelParts.set - 1

    // Filter targets to the current rotation's boss_type per encounter, or stale rows
    // from rotated-out bosses overwrite prime targets.
    const currentConfig = getSeasonConfigById(getSeasonConfigIdForOffset(0).id)
    const allowedTypeByEncounter = new Map<number, string>()
    currentConfig.bosses.forEach((b) => {
      if (b.rarity !== levelParts.rarity) return
      if (b.set + 1 !== levelParts.set) return
      allowedTypeByEncounter.set(b.encounter_id, b.boss_type)
    })

    // Primes have their own Name, so filter by (rarity, set) to get all 3 encounters.
    const [
      bossHpData,
      playerMapping,
      damageResult,
      officerTargetRow,
      plannerSkippedPrimes
    ] = await Promise.all([
      getAllBossHp(guildCode),
      guildRosterQuery(
        supabase,
        guildCode,
        'display_name, is_current, is_active'
      ),
      // Keep killing-blow rows: sweep classification needs them.
      supabase
        .from('EOT_GR_data')
        .select(
          'displayName, Name, set, damageDealt, remainingHp, maxHp, Season, rarity, encounterId, loopIndex'
        )
        .eq('Guild', guildCode)
        .eq('Season', season)
        .eq('rarity', levelParts.rarity)
        .eq('set', setZeroIndexed)
        .eq('damageType', 'Battle')
        .gt('damageDealt', 0)
        .in('encounterId', [0, 1, 2])
        .order('startedOn', { ascending: false }),
      supabase
        .from('boss_target_tokens')
        .select(
          'boss_name, encounter_id, target_tokens, skip, source, seeded_from_seasons, season_number'
        )
        .eq('guild_code', guildCode)
        .eq('rarity', levelParts.rarity)
        .eq('set', levelParts.set)
        .in('season_number', [season, LEGACY_SEASON]),
      getSkippedPrimeEncounters(supabase, guildCode, season, level)
    ])
    if (damageResult.error) {
      logger.error(
        {
          guildCode,
          season,
          bossName,
          level,
          error: damageResult.error
        },
        'getBossLevelTokenPerformance: damage query failed'
      )
      return {}
    }

    const damageRows = (damageResult.data ?? []) as DamageRow[]
    if (damageRows.length === 0) return {}

    // The RPC passes the display name, but every store uses the bossType slug.
    const resolvedSlug =
      damageRows.find((r) => r.encounterId === 0 && r.Name)?.Name ?? bossName
    const viewingCurrentSlot = allowedTypeByEncounter.get(0) === resolvedSlug

    // Off-rotation rows are stale; season rows beat the '' legacy row; the sentinel is neither skip nor target.
    type OfficerTargetRow = {
      boss_name: string
      encounter_id: number
      target_tokens: number
      skip: boolean | null
      source: string | null
      seeded_from_seasons: string | null
      season_number: string | null
    }
    const scopedOfficerRows = selectSeasonScoped(
      (officerTargetRow?.data as OfficerTargetRow[] | null) ?? [],
      season,
      (row) => `${row.boss_name}__${row.encounter_id}`
    )
    const officerTargetByEncounter = new Map<number, number>()
    const officerSkipByEncounter = new Map<number, boolean>()
    scopedOfficerRows.forEach((row) => {
      const expectedType = viewingCurrentSlot
        ? allowedTypeByEncounter.get(row.encounter_id)
        : row.encounter_id === 0
          ? resolvedSlug
          : undefined
      if (!expectedType || row.boss_name !== expectedType) return
      if (isOfficerSkip(row)) {
        officerSkipByEncounter.set(row.encounter_id, true)
        return
      }
      if (row.skip !== true && row.target_tokens > 0) {
        officerTargetByEncounter.set(row.encounter_id, row.target_tokens)
      }
    })

    const activeCurrentPlayers = new Set<string>()
    ;(playerMapping.data ?? []).forEach(
      (row: { display_name: string | null }) => {
        if (row.display_name)
          activeCurrentPlayers.add(normalizeDisplayName(row.display_name))
      }
    )

    const bossKey = `${resolvedSlug}_${level}`
    const mainHp = lookupBossHp(
      resolvedSlug,
      bossKey,
      bossHpData.byBossName ?? {}
    )
    const prime1Hp = lookupPrimeBossHp(
      resolvedSlug,
      level,
      bossHpData.primes ?? {},
      1
    )
    const prime2Hp = lookupPrimeBossHp(
      resolvedSlug,
      level,
      bossHpData.primes ?? {},
      2
    )
    // A 0 HP lookup drops the encounter; log so name drift shows up.
    if (mainHp <= 0) {
      logger.warn(
        { guildCode, season, bossName, level },
        'getBossLevelTokenPerformance: main boss HP lookup failed'
      )
    }
    if (prime1Hp <= 0) {
      logger.warn(
        { guildCode, season, bossName, level },
        'getBossLevelTokenPerformance: prime1 HP lookup failed'
      )
    }
    if (prime2Hp <= 0) {
      logger.warn(
        { guildCode, season, bossName, level },
        'getBossLevelTokenPerformance: prime2 HP lookup failed'
      )
    }

    // Baseline = sweep-free avg; player = non-sweeps + sweeps clearing GREATEST(player avg, baseline).
    const encounterAgg = new Map<
      number,
      { totalDamage: number; totalAttacks: number; hp: number }
    >()
    encounterAgg.set(0, { totalDamage: 0, totalAttacks: 0, hp: mainHp })
    encounterAgg.set(1, { totalDamage: 0, totalAttacks: 0, hp: prime1Hp })
    encounterAgg.set(2, { totalDamage: 0, totalAttacks: 0, hp: prime2Hp })

    type Bucket = { index: number; perLoop: Map<number, number> }
    const perPlayer = new Map<string, Map<number, Bucket>>()
    const encounters: number[] = []
    const groupLimits: [number, number][] = []
    const loopLimits: [number, number][] = []
    const rows = new Float64Array(damageRows.length * 4)
    let offset = 0

    for (const row of damageRows) {
      const eid = row.encounterId
      if (!row.displayName || typeof eid !== 'number') continue
      const agg = encounterAgg.get(eid)
      if (!agg || agg.hp <= 0) continue
      const damage = row.damageDealt ?? 0
      const sweep = isSweepRow(row)
      // Former members still contribute to the sweep-free guild baseline.
      if (!sweep) {
        agg.totalDamage += damage
        agg.totalAttacks++
      }
      let playerMap = perPlayer.get(row.displayName)
      if (!playerMap) {
        if (!activeCurrentPlayers.has(normalizeDisplayName(row.displayName)))
          continue
        playerMap = new Map()
        perPlayer.set(row.displayName, playerMap)
      }
      let bucket = playerMap.get(eid)
      if (!bucket) {
        bucket = { index: encounters.length, perLoop: new Map() }
        playerMap.set(eid, bucket)
        encounters.push(eid)
        groupLimits.push([0, 0])
      }
      groupLimits[bucket.index]![1]++
      if (!sweep) groupLimits[bucket.index]![0]++

      let loop = -1
      const index = row.loopIndex
      // Only ordinary attacks historically counted negative loop indices.
      if (
        includePerLoop &&
        typeof index === 'number' &&
        Number.isFinite(index) &&
        (!sweep || index >= 0)
      ) {
        loop = bucket.perLoop.get(index) ?? loopLimits.length
        if (loop === loopLimits.length) {
          bucket.perLoop.set(index, loop)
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
    if (!offset) return {}

    const guildAvgPerEncounter = new Map<number, number | null>()
    const expectedTokensPerEncounter = new Map<number, number | null>()
    encounterAgg.forEach((agg, eid) => {
      if (agg.hp <= 0 || agg.totalDamage <= 0 || agg.totalAttacks <= 0) {
        guildAvgPerEncounter.set(eid, null)
        expectedTokensPerEncounter.set(eid, null)
        return
      }
      const guildAvgDamage = agg.totalDamage / agg.totalAttacks
      guildAvgPerEncounter.set(eid, guildAvgDamage)
      const expected = agg.hp / guildAvgDamage
      expectedTokensPerEncounter.set(
        eid,
        Number.isFinite(expected) && expected > 0 ? expected : null
      )
    })

    const totals = await performanceTotals(
      rows.subarray(0, offset),
      Float64Array.from(
        encounters,
        (eid) => guildAvgPerEncounter.get(eid) ?? 0
      ),
      groupLimits.concat(loopLimits)
    )
    function readTotals(index: number) {
      return { total: totals[index * 2]!, count: totals[index * 2 + 1]! }
    }

    const encounterKey = (eid: number): string => {
      const name = eid === 0 ? 'Main' : eid === 1 ? 'Prime1' : 'Prime2'
      return `${name}_${level}`
    }

    const result = new Map<string, Map<string, TokenPerformanceEntry>>()
    perPlayer.forEach((encounterMap, playerName) => {
      const entry = new Map<string, TokenPerformanceEntry>()

      encounterMap.forEach((bucket, eid) => {
        const data = readTotals(bucket.index)
        if (data.count <= 0) return
        const agg = encounterAgg.get(eid)
        if (!agg || agg.hp <= 0) return

        const expectedTokens = expectedTokensPerEncounter.get(eid) ?? null
        const encounterSkipped =
          eid !== 0 &&
          (officerSkipByEncounter.get(eid) === true ||
            plannerSkippedPrimes.has(eid as 1 | 2))
        const resolved = resolveExpectedTokens({
          officerTargetTokens: officerTargetByEncounter.get(eid) ?? null,
          perBossTokens: expectedTokens,
          perBossSampleCount: agg.totalAttacks,
          guildCohort: null,
          skip: encounterSkipped
        })

        const scored = computePerformanceScoreAggregate({
          actualDamage: data.total,
          tokensSpent: data.count,
          bossHp: agg.hp,
          expectedTokens: resolved.expectedTokens
        })

        const expectedDamage =
          resolved.expectedTokens !== null &&
          resolved.expectedTokens > 0 &&
          agg.hp > 0
            ? data.count * (agg.hp / resolved.expectedTokens)
            : null

        const encounterEntry: TokenPerformanceData[string][string] = {
          score: scored.score,
          tier: resolved.tier,
          tokensSpent: data.count,
          expectedTokens: resolved.expectedTokens,
          actualDamage: data.total,
          expectedDamage
        }

        if (includePerLoop && bucket.perLoop.size > 0) {
          const perLoop = buildPerLoopEntries(
            Array.from(
              bucket.perLoop,
              ([loop, index]): [number, ReturnType<typeof readTotals>] => [
                loop,
                readTotals(encounters.length + index)
              ]
            ),
            agg.hp,
            resolved.expectedTokens
          )
          if (perLoop) encounterEntry.perLoop = perLoop
        }

        entry.set(encounterKey(eid), encounterEntry)
      })

      if (entry.size > 0) {
        result.set(playerName, entry)
      }
    })

    return materializeBossLevelTokenPerformance(result)
  } catch (err) {
    logger.error(
      { guildCode, season, bossName, level, error: err },
      'getBossLevelTokenPerformance failed'
    )
    return {}
  }
}

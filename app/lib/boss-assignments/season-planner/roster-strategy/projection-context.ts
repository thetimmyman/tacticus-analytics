import 'server-only'
import type { prepareSignalHistory } from './signals'

import { prepareTokenReplay } from '../token-replay'
import { getAllBossHp } from '@/app/lib/data/boss-hp'
import type { ensureRotationSnapshot } from '@/app/lib/loki/rotation-cache'
import {
  FIRST_SEASON_START_MS,
  GLOBAL_CONFIG,
  SEASON_DURATION_SECONDS,
  SEASON_NUMBER_OFFSET,
  getSeasonConfigForSeasonNumber
} from '@/app/lib/loki/season-configs'
import { buildPlanFromNowSnapshot } from '@/app/lib/boss-assignments/season-planner/snapshot'
import { resolvePlanningRotation } from '@/app/lib/boss-assignments/season-planner/planning-rotation'
import { computeSeasonWindowMs } from '@/app/lib/boss-assignments/season-planner/season-window'
import { getActiveProgressionConfig } from '@/app/lib/boss-assignments/progression-config'
import { computeRemainingBossSequence } from '@/app/lib/boss-assignments/season-sequence'
import { loadSkippedPrimesForSeason } from '@/app/lib/boss-assignments/resolve-skipped-primes'
import {
  estimateDamage,
  type DamageModel
} from '@/app/lib/boss-assignments/season-planner/damage-model'
import type { StageTemplate } from '@/app/lib/boss-assignments/season-planner/planner-engine'
import type {
  ProjectionContext,
  RosterStrategyGuild,
  RosterStrategySeasonSpec,
  StrategyBattleRow,
  SupabaseService
} from './types'

export const estimatePersonalDamage = (
  model: DamageModel,
  args: Parameters<typeof estimateDamage>[1]
) => {
  const est = estimateDamage(model, args)
  return est.source === 'player_target' ? est : null
}

export const filterBattleRowsForProjection = (
  rows: StrategyBattleRow[],
  args: {
    season: string
    seasonStartMs: number
    snapshotMs: number
    times?: ReadonlyMap<string, number>
  }
): StrategyBattleRow[] =>
  rows.filter((row) => {
    const rowSeason = String(row.Season)
    const startedMs =
      args.times?.get(row.startedOn) ?? new Date(row.startedOn).getTime()
    return (
      rowSeason === args.season &&
      Number.isFinite(startedMs) &&
      startedMs >= args.seasonStartMs &&
      startedMs <= args.snapshotMs
    )
  })

export const filterSignalRowsForProjection = (
  rows: StrategyBattleRow[],
  referenceMs: number
): StrategyBattleRow[] =>
  rows.filter((row) => {
    const startedMs = new Date(row.startedOn).getTime()
    return Number.isFinite(startedMs) && startedMs <= referenceMs
  })

export const filterTokenRowsForProjection = filterBattleRowsForProjection

export const resolveSignalReferenceMs = (
  requestedSnapshotMs: number,
  nowMs = Date.now()
): number =>
  Number.isFinite(requestedSnapshotMs)
    ? Math.min(requestedSnapshotMs, nowMs)
    : nowMs

export function projectionWindow(season: string, requestedSnapshotMs: number) {
  const seasonNumber = Number.parseInt(season, 10)
  const misc = GLOBAL_CONFIG?.guildBoss?.misc ?? {}
  const bufferAfterSeasonEnd =
    typeof misc.bufferAfterSeasonEnd === 'number'
      ? misc.bufferAfterSeasonEnd
      : 86_400
  const { seasonStartMs, seasonEndMs } = computeSeasonWindowMs(seasonNumber, {
    firstSeasonStartMs: FIRST_SEASON_START_MS,
    seasonDurationSeconds: SEASON_DURATION_SECONDS,
    bufferAfterSeasonEndSeconds: bufferAfterSeasonEnd,
    seasonNumberOffset: SEASON_NUMBER_OFFSET
  })
  const boundedSeasonEndMs = Math.max(seasonStartMs, seasonEndMs - 1)
  const effectiveSnapshotMs = Math.min(
    Math.max(
      Number.isFinite(requestedSnapshotMs) ? requestedSnapshotMs : Date.now(),
      seasonStartMs
    ),
    boundedSeasonEndMs
  )
  return {
    season,
    seasonNumber,
    seasonStartMs,
    seasonEndMs,
    effectiveSnapshotMs
  }
}

export const buildProjectionContext = async (args: {
  service: SupabaseService
  sharedSeason?: Pick<ProjectionContext, 'spent' | 'tokenStateFor'> | undefined
  guild: RosterStrategyGuild
  seasonSpec: RosterStrategySeasonSpec
  window: ReturnType<typeof projectionWindow>
  snapshotMs: number
  battleRows: StrategyBattleRow[]
  signals: ReturnType<typeof prepareSignalHistory>
  times: ReadonlyMap<string, number>
  liveRotation: Awaited<ReturnType<typeof ensureRotationSnapshot>>
}): Promise<ProjectionContext> => {
  const { seasonNumber, seasonStartMs, seasonEndMs, effectiveSnapshotMs } =
    args.window
  const effectiveSnapshotAt = new Date(effectiveSnapshotMs).toISOString()
  const signalReferenceMs = resolveSignalReferenceMs(args.snapshotMs)

  // Shared by the before/after projections so both use the same skips.
  const [bossHpData, progressionConfig, skippedPrimes] = await Promise.all([
    getAllBossHp(args.guild.guildCode),
    getActiveProgressionConfig(args.guild.guildCode, seasonNumber),
    loadSkippedPrimesForSeason(
      args.service,
      args.guild.guildCode,
      args.seasonSpec.season
    )
  ])
  const { rotation, seasonId } = resolvePlanningRotation({
    configId: args.seasonSpec.configId,
    seasonConfig: getSeasonConfigForSeasonNumber(seasonNumber),
    liveRotation: args.liveRotation
  })

  const snapshot = await buildPlanFromNowSnapshot({
    supabase: args.service,
    guildCode: args.guild.guildCode,
    season: args.seasonSpec.season,
    seasonId,
    snapshotAt: effectiveSnapshotAt,
    bossHpData,
    rotationSnapshot: rotation,
    preferAsOfStatus: true,
    progressionConfig
  })

  const { tokenStateFor, spent } =
    args.sharedSeason ??
    prepareSeason(
      args.battleRows,
      args.seasonSpec.season,
      seasonStartMs,
      effectiveSnapshotMs,
      args.times
    )
  const { recent, events, damageModel, guildAvgTokenDamage } =
    args.signals(signalReferenceMs)
  const remainingBossSequence = computeRemainingBossSequence({
    progressionConfig,
    currentStageCode: snapshot.stageCode,
    currentLoopIndex: snapshot.loopIndex,
    seasonBosses: rotation?.currentBosses ?? [],
    bossHpData,
    guildAvgDamage: guildAvgTokenDamage,
    currentStageHp: {
      mainRemainingHp: snapshot.encounters.main.remainingHp,
      prime1RemainingHp: snapshot.encounters.prime1.remainingHp,
      prime2RemainingHp: snapshot.encounters.prime2.remainingHp
    },
    skippedPrimes
  })

  const stageTemplates: StageTemplate[] = remainingBossSequence.map(
    (entry) => ({
      stageCode: entry.stageCode,
      encounters: {
        0: {
          bossName: entry.encounters.main.bossName,
          maxHp: entry.encounters.main.maxHp
        },
        1: {
          bossName:
            entry.encounters.prime1?.bossName ??
            `${entry.encounters.main.bossName}_Prime1`,
          maxHp: entry.encounters.prime1?.maxHp ?? 0
        },
        2: {
          bossName:
            entry.encounters.prime2?.bossName ??
            `${entry.encounters.main.bossName}_Prime2`,
          maxHp: entry.encounters.prime2?.maxHp ?? 0
        }
      }
    })
  )

  return {
    guildCode: args.guild.guildCode,
    season: args.seasonSpec.season,
    seasonId,
    seasonStartMs,
    seasonEndMs,
    seasonStartAt: new Date(seasonStartMs).toISOString(),
    seasonEndAt: new Date(seasonEndMs).toISOString(),
    snapshotAt: effectiveSnapshotAt,
    timeZone: args.guild.timeZone || 'UTC',
    snapshot,
    seasonBosses: rotation?.currentBosses ?? [],
    remainingBossSequence,
    stageTemplates,
    // The current stage comes from the snapshot, so zero skipped primes here too.
    raidState: {
      stageCode: snapshot.stageCode,
      loopIndex: snapshot.loopIndex,
      encounters: {
        0: {
          encounterId: 0,
          stageCode: snapshot.encounters.main.stageCode,
          loopIndex: snapshot.encounters.main.loopIndex,
          bossName: snapshot.encounters.main.bossName,
          maxHp: snapshot.encounters.main.maxHp,
          remainingHp: snapshot.encounters.main.remainingHp
        },
        1: {
          encounterId: 1,
          stageCode: snapshot.encounters.prime1.stageCode,
          loopIndex: snapshot.encounters.prime1.loopIndex,
          bossName: snapshot.encounters.prime1.bossName,
          maxHp: skippedPrimes.get(snapshot.stageCode)?.has(1)
            ? 0
            : snapshot.encounters.prime1.maxHp,
          remainingHp: skippedPrimes.get(snapshot.stageCode)?.has(1)
            ? 0
            : snapshot.encounters.prime1.remainingHp
        },
        2: {
          encounterId: 2,
          stageCode: snapshot.encounters.prime2.stageCode,
          loopIndex: snapshot.encounters.prime2.loopIndex,
          bossName: snapshot.encounters.prime2.bossName,
          maxHp: skippedPrimes.get(snapshot.stageCode)?.has(2)
            ? 0
            : snapshot.encounters.prime2.maxHp,
          remainingHp: skippedPrimes.get(snapshot.stageCode)?.has(2)
            ? 0
            : snapshot.encounters.prime2.remainingHp
        }
      }
    },
    damageModel,
    tokenStateFor,
    spent,
    recent,
    events,
    progressionConfig
  }
}

// Both guilds use the same cluster histories and bounded season snapshot.
function prepareSeason(
  rows: StrategyBattleRow[],
  season: string,
  seasonStartMs: number,
  snapshotMs: number,
  times: ReadonlyMap<string, number>
) {
  const scoped = filterBattleRowsForProjection(rows, {
    season,
    seasonStartMs,
    snapshotMs,
    times
  })
  const spent = new Map<string, number>()
  for (const row of scoped) {
    if (row.damageType === 'Battle')
      spent.set(row.userId, (spent.get(row.userId) ?? 0) + 1)
  }
  return {
    spent,
    tokenStateFor: prepareTokenReplay(
      scoped,
      new Date(seasonStartMs),
      new Date(snapshotMs),
      times
    )
  }
}

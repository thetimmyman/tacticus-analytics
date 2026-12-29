import 'server-only'

import { inferHourlyAvailability } from '@/app/lib/boss-assignments/season-planner/availability'
import {
  generateSessions,
  pickSessionTemplates
} from '@/app/lib/boss-assignments/season-planner/sessions'
import {
  planSeason,
  type PlannerPlayer,
  type PlannerResult
} from '@/app/lib/boss-assignments/season-planner/planner-engine'
import { estimateDamage } from '@/app/lib/boss-assignments/season-planner/damage-model'
import {
  MAX_TOKENS,
  SEASON_MAX_SPENDABLE_TOKENS,
  TWELVE_HOURS_IN_SECONDS
} from '@/app/lib/calculations/token-calculation'
import { computeSeasonTokenAggregates } from '@/app/lib/season-forecast/season-token-economy'
import {
  summarizeMemberContributions,
  summarizePlannerResult,
  type StrategyMemberContribution,
  type StrategyPlanDelta,
  type StrategyPlanSummary
} from '@/app/lib/boss-assignments/season-planner/roster-strategy-core'
import { OPTIMIZER_EVALUATION_MULTIPLIER, aggregateSummaries } from './shared'
import { estimatePersonalDamage } from './projection-context'
import type {
  ProjectionContext,
  RosterStrategyMember,
  RosterStrategyProjection
} from './types'

const buildPlannerPlayers = (args: {
  members: RosterStrategyMember[]
  context: ProjectionContext
  lookbackDays: number
  sessionsPerDay: number
}): PlannerPlayer[] => {
  return args.members.map((member) => {
    const availability = inferHourlyAvailability({
      timeZone: args.context.timeZone,
      observedDays: args.lookbackDays,
      eventTimestamps: args.context.events.get(member.playerId) ?? []
    })
    const templates = pickSessionTemplates({
      windows: availability.windows,
      maxPerDay: args.sessionsPerDay
    })
    const sessions = generateSessions({
      seasonStartAt: args.context.snapshotAt,
      seasonEndAt: args.context.seasonEndAt,
      timeZone: args.context.timeZone,
      templates
    })

    return {
      playerId: member.playerId,
      displayName: member.displayName,
      sessionsAt: sessions
        .map((session) => new Date(session.at).getTime())
        .filter((ms) => Number.isFinite(ms)),
      tokenState: args.context.tokenStateFor(member.playerId),
      seasonSpent: args.context.spent.get(member.playerId) ?? 0
    }
  })
}

const computeTokenEconomy = (args: {
  context: ProjectionContext
  players: PlannerPlayer[]
  lookbackDays: number
}) => {
  const snapshotMs = new Date(args.context.snapshotAt).getTime()
  const secondsRemaining = Math.max(
    0,
    (args.context.seasonEndMs - snapshotMs) / 1000
  )
  const regenToEnd = Math.floor(secondsRemaining / TWELVE_HOURS_IN_SECONDS)
  const seasonAgeDays = (snapshotMs - args.context.seasonStartMs) / 86_400_000
  const rateWindowDays = Math.min(args.lookbackDays, Math.max(1, seasonAgeDays))

  return computeSeasonTokenAggregates({
    players: args.players.map((player) => ({
      bank: player.tokenState.available,
      usedThisSeason: args.context.spent.get(player.playerId) ?? 0,
      recentBattleCount: args.context.recent.get(player.playerId) ?? 0
    })),
    regenToEnd,
    daysRemaining: secondsRemaining / 86_400,
    rateWindowDays,
    seasonMaxTokens: SEASON_MAX_SPENDABLE_TOKENS,
    regenPerDay: 86_400 / TWELVE_HOURS_IN_SECONDS
  })
}

const projectContext = (args: {
  guildCode: string
  context: ProjectionContext
  members: RosterStrategyMember[]
  lookbackDays: number
  sessionsPerDay: number
}): { result: PlannerResult; summary: StrategyPlanSummary } => {
  const players = buildPlannerPlayers({
    members: args.members,
    context: args.context,
    lookbackDays: args.lookbackDays,
    sessionsPerDay: args.sessionsPerDay
  })
  const economy = computeTokenEconomy({
    context: args.context,
    players,
    lookbackDays: args.lookbackDays
  })

  const result = planSeason({
    players,
    initialRaidState: args.context.raidState,
    stageTemplates: args.context.stageTemplates,
    options: {
      snapshotAt: new Date(args.context.snapshotAt).getTime(),
      seasonEndAt: args.context.seasonEndMs,
      stamina: {
        max: MAX_TOKENS,
        regenerationSeconds: TWELVE_HOURS_IN_SECONDS,
        amountPerTick: 1
      },
      optionalSpendMinHpMultiplier: 1.25,
      seasonMaxTokens: SEASON_MAX_SPENDABLE_TOKENS
    },
    estimateDamage: ({ playerId, encounter }) => {
      // Full cascade: player_target alone projects 0 without per-boss history.
      const est = estimateDamage(args.context.damageModel, {
        playerId,
        bossName: encounter.bossName,
        stageCode: encounter.stageCode,
        encounterId: encounter.encounterId
      })
      return est.expectedDamage ?? 0
    },
    progressionConfig: args.context.progressionConfig
  })

  return {
    result,
    summary: summarizePlannerResult({
      guildCode: args.guildCode,
      memberCount: args.members.length,
      result,
      tokensRemainingSpendable: economy.tokensRemaining
    })
  }
}

export const summarizeProjectionContributions = (
  results: PlannerResult[]
): StrategyMemberContribution[] => {
  const allSessions = results.flatMap((result) => result.sessions)
  return allSessions.length > 0 ? summarizeMemberContributions(allSessions) : []
}

export const projectGuildWindow = (args: {
  guildCode: string
  contexts: ProjectionContext[]
  members: RosterStrategyMember[]
  lookbackDays: number
  sessionsPerDay: number
}): RosterStrategyProjection => {
  const seasonRows = args.contexts.map((context) => {
    const projected = projectContext({
      guildCode: args.guildCode,
      context,
      members: args.members,
      lookbackDays: args.lookbackDays,
      sessionsPerDay: args.sessionsPerDay
    })
    return {
      season: context.season,
      seasonId: context.seasonId,
      summary: projected.summary,
      result: projected.result
    }
  })

  return {
    guildCode: args.guildCode,
    aggregate: aggregateSummaries(
      args.guildCode,
      seasonRows.map((row) => row.summary)
    ),
    seasons: seasonRows.map(({ result: _result, ...row }) => row),
    contributions: summarizeProjectionContributions(
      seasonRows.map((row) => row.result)
    )
  }
}

export const candidateFit = (
  candidate: RosterStrategyMember,
  contexts: ProjectionContext[]
): { fitDamage: number; sampleCount: number } => {
  let damageSum = 0
  let sampleCount = 0

  for (const context of contexts) {
    for (const stage of context.remainingBossSequence.slice(0, 10)) {
      for (const encounter of [
        stage.encounters.main,
        stage.encounters.prime1,
        stage.encounters.prime2
      ]) {
        if (!encounter) continue
        if (encounter.skipped) continue
        const est = estimatePersonalDamage(context.damageModel, {
          playerId: candidate.playerId,
          bossName: encounter.bossName,
          stageCode: stage.stageCode,
          encounterId:
            encounter === stage.encounters.main
              ? 0
              : encounter === stage.encounters.prime1
                ? 1
                : 2
        })
        if (est?.expectedDamage != null && est.expectedDamage > 0) {
          damageSum += est.expectedDamage
          sampleCount += est.sampleCount
        }
      }
    }
  }

  return {
    fitDamage: Math.round(damageSum),
    sampleCount
  }
}

export const replaceMember = (
  members: RosterStrategyMember[],
  outgoingPlayerId: string,
  incoming: RosterStrategyMember
) =>
  members.map((member) =>
    member.playerId === outgoingPlayerId ? incoming : member
  )

export const optimizerEvaluationBudget = (optimizerLimit: number): number =>
  Math.max(1, optimizerLimit) * OPTIMIZER_EVALUATION_MULTIPLIER

export const isOptimizerDeltaBeneficial = (delta: StrategyPlanDelta): boolean =>
  delta.score > 0 &&
  delta.bossesDefeated >= 0 &&
  delta.loopAdvances >= 0 &&
  delta.appliedDamage >= 0 &&
  delta.expectedDamage >= 0 &&
  (delta.bossesDefeated > 0 ||
    delta.loopAdvances > 0 ||
    delta.appliedDamage > 0 ||
    delta.expectedDamage > 0)

import 'server-only'
import { batchFits } from './fit'
import { batchProjection, batchScenarios, batchSummaries } from './batch'

import { guildAvailability } from '@/app/lib/boss-assignments/season-planner/availability'
import { guildSessions } from '../guild-sessions'
import {
  planSeason,
  type PlannerPlayer,
  type PlannerResult
} from '@/app/lib/boss-assignments/season-planner/planner-engine'
import {
  estimateDamage,
  makeDamageTargetKey
} from '@/app/lib/boss-assignments/season-planner/damage-model'
import {
  MAX_TOKENS,
  SEASON_MAX_SPENDABLE_TOKENS,
  TWELVE_HOURS_IN_SECONDS
} from '@/app/lib/calculations/token-calculation'
import { spendableCapacity } from '@/app/lib/season-forecast/season-token-economy'
import {
  summarizeMemberContributions,
  finalizeContributions,
  summarizePlannerResult,
  type StrategyMemberContribution,
  type StrategyPlanDelta
} from '@/app/lib/boss-assignments/season-planner/roster-strategy-core'
import { OPTIMIZER_EVALUATION_MULTIPLIER, aggregateSummaries } from './shared'
import { estimatePersonalDamage } from './projection-context'
import type {
  ProjectionContext,
  RosterStrategyMember,
  RosterStrategyProjection
} from './types'

type SeasonInputs = Pick<
  ProjectionContext,
  | 'season'
  | 'seasonId'
  | 'snapshotAt'
  | 'seasonEndMs'
  | 'seasonEndAt'
  | 'timeZone'
  | 'events'
  | 'spent'
  | 'tokenStateFor'
  | 'raidState'
  | 'stageTemplates'
  | 'damageModel'
  | 'progressionConfig'
>

// One closure per request, guild and season snapshot. Scheduling options and
// histories are fixed here. Display names come from the current roster.
function createSeasonProjector(
  context: SeasonInputs,
  lookbackDays: number,
  sessionsPerDay: number,
  playerIds: string[],
  guildCode: string
) {
  const snapshotMs = new Date(context.snapshotAt).getTime()
  const regen = Math.max(
    0,
    Math.floor(
      (context.seasonEndMs - snapshotMs) / 1000 / TWELVE_HOURS_IN_SECONDS
    )
  )
  const cache = new Map<string, ReturnType<typeof prepare>>()
  const availabilityFor = guildAvailability(
    context.events,
    lookbackDays,
    context.timeZone
  )
  const sessionsFor = guildSessions(playerIds, availabilityFor, {
    seasonStartAt: context.snapshotAt,
    seasonEndAt: context.seasonEndAt,
    timeZone: context.timeZone,
    sessionsPerDay
  })
  function prepare(playerId: string) {
    const tokenState = Object.freeze(context.tokenStateFor(playerId))
    const seasonSpent = context.spent.get(playerId) ?? 0
    return {
      sessionsAt: Object.freeze(sessionsFor(playerId)),
      tokenState,
      seasonSpent,
      capacity: spendableCapacity(
        tokenState.available,
        seasonSpent,
        regen,
        SEASON_MAX_SPENDABLE_TOKENS
      )
    }
  }

  function preparedFor(playerId: string) {
    let value = cache.get(playerId)
    if (!value) {
      value = prepare(playerId)
      cache.set(playerId, value)
    }
    return value
  }
  const season: Omit<Parameters<typeof planSeason>[0], 'players'> = {
    initialRaidState: context.raidState,
    stageTemplates: context.stageTemplates,
    options: {
      snapshotAt: snapshotMs,
      seasonEndAt: context.seasonEndMs,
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
      const est = estimateDamage(context.damageModel, {
        playerId,
        bossName: encounter.bossName,
        stageCode: encounter.stageCode,
        encounterId: encounter.encounterId
      })
      return est.expectedDamage ?? 0
    },
    progressionConfig: context.progressionConfig
  }
  function full(members: RosterStrategyMember[]) {
    let remaining = 0
    const players = members.map(({ playerId, displayName }): PlannerPlayer => {
      const prepared = preparedFor(playerId)
      remaining += prepared.capacity
      return {
        playerId,
        displayName,
        sessionsAt: [...prepared.sessionsAt],
        tokenState: { ...prepared.tokenState },
        seasonSpent: prepared.seasonSpent
      }
    })
    const result = planSeason({ ...season, players })
    return {
      result,
      summary: summarizePlannerResult({
        guildCode,
        memberCount: members.length,
        result,
        tokensRemainingSpendable: Math.round(remaining)
      })
    }
  }
  return {
    season,
    preparedFor,
    full,
    batch(rosters: RosterStrategyMember[][]) {
      return (
        batchSummaries(season, guildCode, rosters, preparedFor) ??
        rosters.map((members) => full(members).summary)
      )
    }
  }
}

export const summarizeProjectionContributions = (
  results: PlannerResult[]
): StrategyMemberContribution[] => {
  const allSessions = results.flatMap((result) => result.sessions)
  return allSessions.length > 0 ? summarizeMemberContributions(allSessions) : []
}

export const createGuildProjector = (args: {
  guildCode: string
  contexts: SeasonInputs[]
  lookbackDays: number
  sessionsPerDay: number
}) => {
  // Seed the calendar with the baseline roster. New arrivals use the
  // scalar path once and then share the existing per-season player cache.
  let cached: ReturnType<typeof createSeasonProjector>[] | undefined
  function forRoster(members: RosterStrategyMember[]) {
    if (cached) return cached
    const playerIds = members.map((m) => m.playerId)
    cached = args.contexts.map((context) =>
      createSeasonProjector(
        context,
        args.lookbackDays,
        args.sessionsPerDay,
        playerIds,
        args.guildCode
      )
    )
    return cached
  }
  function finalize(
    projection: NonNullable<ReturnType<typeof batchProjection>>
  ): RosterStrategyProjection {
    return {
      guildCode: args.guildCode,
      aggregate: aggregateSummaries(args.guildCode, projection.summaries),
      seasons: args.contexts.map(({ season, seasonId }, i) => ({
        season,
        seasonId,
        summary: projection.summaries[i]!
      })),
      contributions: finalizeContributions(projection.contributions)
    }
  }
  const projector = {
    scenarios(
      baseline: RosterStrategyMember[],
      after?: RosterStrategyMember[],
      alternatives: RosterStrategyMember[][] = []
    ) {
      const combined =
        after || alternatives.length
          ? batchScenarios(
              forRoster(baseline),
              args.guildCode,
              after ? [baseline, after] : [baseline],
              alternatives
            )
          : null
      if (combined) {
        return {
          baseline: finalize(combined.full[0]!),
          after: combined.full[1] ? finalize(combined.full[1]) : null,
          projections: combined.alternatives.map((rows) =>
            aggregateSummaries(args.guildCode, rows)
          )
        }
      }
      return {
        baseline: projector.full(baseline),
        after: after ? projector.full(after) : null,
        projections: alternatives.length ? projector.batch(alternatives) : []
      }
    },
    batch(rosters: RosterStrategyMember[][]) {
      const projectors = forRoster(rosters[0] ?? [])
      const seasons = projectors.map((project) => project.batch(rosters))
      return rosters.map((_, i) =>
        aggregateSummaries(
          args.guildCode,
          seasons.map((rows) => rows[i]!)
        )
      )
    },
    full(members: RosterStrategyMember[]): RosterStrategyProjection {
      const projectors = forRoster(members)
      const projection = batchProjection(projectors, args.guildCode, members)
      if (projection) return finalize(projection)
      const seasonRows = args.contexts.map((context, i) => {
        const projected = projectors[i]!.full(members)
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
  }
  return projector
}

function* fitTargets(
  contexts: Pick<ProjectionContext, 'remainingBossSequence' | 'damageModel'>[]
) {
  for (const context of contexts) {
    for (const stage of context.remainingBossSequence.slice(0, 10)) {
      for (const encounter of [
        stage.encounters.main,
        stage.encounters.prime1,
        stage.encounters.prime2
      ]) {
        if (!encounter) continue
        if (encounter.skipped) continue
        yield {
          model: context.damageModel,
          target: {
            bossName: encounter.bossName,
            stageCode: stage.stageCode,
            encounterId:
              encounter === stage.encounters.main
                ? 0
                : encounter === stage.encounters.prime1
                  ? 1
                  : 2
          }
        }
      }
    }
  }
}

export function candidateFits(
  members: RosterStrategyMember[],
  contexts: Pick<ProjectionContext, 'remainingBossSequence' | 'damageModel'>[]
) {
  const targets = Array.from(fitTargets(contexts))
  const result =
    members.length * targets.length >= 512
      ? batchFits(
          members,
          targets.map(({ model, target }) => ({
            model,
            key: makeDamageTargetKey(target)
          }))
        )
      : null
  return members.map((member, i) => {
    if (result)
      return {
        member,
        fitDamage: result[2 * i]!,
        sampleCount: result[2 * i + 1]!
      }
    let damageSum = 0
    let sampleCount = 0
    for (const { model, target } of targets) {
      const est = estimatePersonalDamage(model, {
        ...target,
        playerId: member.playerId
      })
      if (est?.expectedDamage != null && est.expectedDamage > 0) {
        damageSum += est.expectedDamage
        sampleCount += est.sampleCount
      }
    }
    return { member, fitDamage: Math.round(damageSum), sampleCount }
  })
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

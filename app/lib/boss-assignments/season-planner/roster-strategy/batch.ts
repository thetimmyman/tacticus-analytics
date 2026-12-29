import { plannerBatch } from '../../../../../packages/solver-core/src/wasmLoader.ts'
import { nextStage } from '../../progression-config-shared.ts'
import type { planSeason, PlannerPlayer, EncounterId } from '../planner-engine'
import type { StrategyPlanSummary } from '../roster-strategy-core'

type Season = Omit<Parameters<typeof planSeason>[0], 'players'>
type Prepared = Pick<PlannerPlayer, 'tokenState' | 'seasonSpent'> & {
  sessionsAt: readonly number[]
  capacity: number
}
const ids: EncounterId[] = [0, 1, 2]
const width = 9

// One request per season. Only numeric indices cross the boundary, including
// the distinct snapshot stage (its boss names and HP can differ from templates).
export function packSeason(
  season: Season,
  rosters: { playerId: string }[][],
  prepare: (id: string) => Prepared
) {
  try {
    const {
      options,
      initialRaidState: initial,
      progressionConfig: config
    } = season
    const { snapshotAt, seasonEndAt, stamina } = options
    if (
      stamina.amountPerTick !== 1 ||
      !options.seasonMaxTokens ||
      seasonEndAt < snapshotAt
    )
      return null
    const names = [...new Set(rosters.flat().map((p) => p.playerId))].sort(
      (a, b) => a.localeCompare(b)
    )
    // Stable sort ties between different spellings depend on each roster's order.
    if (
      names.some((name, i) => i > 0 && name.localeCompare(names[i - 1]!) === 0)
    )
      return null
    const index = new Map(names.map((id, i) => [id, i]))
    const groups = rosters.map((row) => row.map((p) => index.get(p.playerId)!))
    if (groups.some((row) => new Set(row).size !== row.length)) return null
    const templates = new Map(
      season.stageTemplates.map((t) => [t.stageCode, t])
    )
    const stages = [initial, ...templates.values()]
    const positions = new Map(
      [...templates.keys()].map((code, i) => [code, i + 1])
    )
    const edges = stages.map(({ stageCode }) =>
      [0, 1].map((loop) => {
        const sequence = loop ? config.loopSequence : config.firstPassSequence
        if (!sequence.includes(stageCode)) return null
        const next = nextStage(config, stageCode, loop)
        return [positions.get(next.stageCode) ?? 0, next.wrapsLoop]
      })
    )
    const hp = stages.map((stage, i) =>
      ids.map((id) =>
        stage.encounters[id].maxHp > 0
          ? i === 0
            ? initial.encounters[id].remainingHp
            : stage.encounters[id].maxHp
          : 0
      )
    )
    const events: number[][] = []
    const prepared = names.map(prepare)
    const players = prepared.map((p, i) => {
      const times = p.sessionsAt
        .map(Math.trunc)
        .filter((t) => t >= snapshotAt && t < seasonEndAt)
        .sort((a, b) => a - b)
      times.forEach((at, j) =>
        events.push([at, i, times[j + 1] ?? seasonEndAt])
      )
      const cache = new Map<string, number>()
      const damage = stages.map((stage, s) =>
        ids.map((id) => {
          if (hp[s]![id]! <= 0) return 0
          const encounter =
            s === 0
              ? initial.encounters[id]
              : {
                  ...stage.encounters[id],
                  stageCode: stage.stageCode,
                  encounterId: id,
                  loopIndex: 0,
                  remainingHp: stage.encounters[id].maxHp
                }
          const key = JSON.stringify([
            encounter.stageCode,
            encounter.encounterId,
            encounter.bossName
          ])
          if (!cache.has(key))
            cache.set(
              key,
              Math.max(
                0,
                season.estimateDamage({ playerId: names[i]!, encounter })
              )
            )
          return cache.get(key)!
        })
      )
      return {
        available: Math.max(
          0,
          Math.min(stamina.max, Math.floor(p.tokenState.available))
        ),
        next: p.tokenState.nextRegenAt,
        spent: Math.max(0, Math.trunc(p.seasonSpent ?? 0)),
        damage
      }
    })
    events.sort((a, b) => a[0]! - b[0]! || a[1]! - b[1]!)
    const input = JSON.stringify({
      players,
      groups,
      events,
      hp,
      edges,
      start: snapshotAt,
      end: seasonEndAt,
      max: stamina.max,
      tick: stamina.regenerationSeconds * 1000,
      cap: options.seasonMaxTokens,
      mult: options.optionalSpendMinHpMultiplier,
      looping: initial.loopIndex !== 0
    })
    return {
      input,
      groups,
      stages,
      prepared,
      initial,
      names,
      events,
      cap: options.seasonMaxTokens
    }
  } catch {
    return null
  }
}

export function batchSummaries(
  season: Season,
  guildCode: string,
  rosters: { playerId: string }[][],
  prepare: (id: string) => Prepared
): StrategyPlanSummary[] | null {
  const run = plannerBatch('roster_summaries')
  if (!run || !rosters.length) return null
  const packed = packSeason(season, rosters, prepare)
  if (!packed) return null
  const { input, groups, stages, prepared, initial, cap } = packed
  try {
    const output = run(input)
    if (
      !(output instanceof Float64Array) ||
      output.length !== width * groups.length ||
      !output.every((n) => Number.isFinite(n) && n >= 0)
    )
      return null
    const results: StrategyPlanSummary[] = []
    for (const [i, row] of groups.entries()) {
      const offset = i * width
      const tokensSpent = output[offset]!
      const tokensHeld = output[offset + 1]!
      const wastedTokens = output[offset + 2]!
      const bossesDefeated = output[offset + 3]!
      const loopAdvances = output[offset + 4]!
      const stage = output[offset + 5]!
      const applied = output[offset + 6]!
      const expected = output[offset + 7]!
      const overkill = output[offset + 8]!
      if (
        ![
          tokensSpent,
          tokensHeld,
          wastedTokens,
          bossesDefeated,
          loopAdvances,
          stage
        ].every(Number.isSafeInteger) ||
        !stages[stage] ||
        loopAdvances > bossesDefeated ||
        tokensSpent > row.length * cap ||
        applied > expected
      )
        return null
      results.push({
        guildCode,
        memberCount: row.length,
        tokensSpent,
        tokensHeld,
        wastedTokens,
        bossesDefeated,
        loopAdvances,
        finalStageCode: stages[stage]!.stageCode,
        finalLoopIndex: initial.loopIndex + loopAdvances,
        appliedDamage: Math.round(applied),
        expectedDamage: Math.round(expected),
        overkillDamage: Math.round(overkill),
        tokenEfficiency: tokensSpent ? Math.round(applied / tokensSpent) : 0,
        tokensRemainingSpendable: Math.round(
          row.reduce((sum, id) => sum + prepared[id]!.capacity, 0)
        )
      })
    }
    return results
  } catch {
    // A trap or unsupported progression invalidates only this season.
    return null
  }
}

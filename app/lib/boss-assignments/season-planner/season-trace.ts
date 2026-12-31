import { plannerBatch } from '../../../../packages/solver-core/src/wasmLoader.ts'
import { packSeason } from './roster-strategy/batch.ts'
import type {
  EncounterId,
  PlannerResult,
  RaidState,
  StageTemplate,
  planSeason
} from './planner-engine.ts'

const count = (n: number) => Number.isSafeInteger(n) && n >= 0
const ids = [0, 1, 2] as const

// The three-token bank bounds the trace to three five-field attacks per session.
export function seasonTrace(
  args: Parameters<typeof planSeason>[0],
  clone: (state: RaidState) => RaidState,
  build: (template: StageTemplate, loop: number) => RaidState
): PlannerResult | null {
  const run = plannerBatch('season_trace')
  const { players, options } = args
  const { stamina, optionalSpendMinHpMultiplier: mult } = options
  if (
    !run ||
    stamina.max !== 3 ||
    !count(stamina.regenerationSeconds) ||
    !stamina.regenerationSeconds ||
    !Number.isFinite(mult) ||
    mult < 0 ||
    players.length > 1024 ||
    players.reduce((n, p) => n + p.sessionsAt.length, 0) < 256
  )
    return null
  try {
    const byId = new Map(players.map((p) => [p.playerId, p]))
    const packed = packSeason(args, [players], (id) => ({
      ...byId.get(id)!,
      capacity: 0
    }))
    if (!packed || packed.events.length < 256 || packed.events.length > 200_000)
      return null
    const { input, stages, events, names, initial } = packed
    const out = run(input)
    if (
      !(out instanceof Float64Array) ||
      out.length !== 8 + 18 * events.length ||
      !out.every((n) => Number.isFinite(n) && n >= 0)
    )
      return null
    const stage = out[0]!,
      loopAdvances = out[1]!,
      bossesDefeated = out[2]!,
      wastedTokens = out[3]!
    if (
      ![stage, loopAdvances, bossesDefeated, wastedTokens].every(count) ||
      !stages[stage] ||
      (stage === 0) !== (bossesDefeated === 0) ||
      !ids.some((id) => out[5 + id]! > 0) ||
      loopAdvances > bossesDefeated
    )
      return null
    const finalRaidState =
      stage === 0
        ? clone(initial)
        : build(stages[stage]!, initial.loopIndex + loopAdvances)
    for (const id of ids) {
      const encounter = finalRaidState.encounters[id]
      if (encounter.maxHp <= 0) {
        if (out[5 + id] !== 0) return null
      } else {
        if (out[5 + id]! > encounter.remainingHp) return null
        encounter.remainingHp = out[5 + id]!
      }
    }
    const sessions: PlannerResult['sessions'] = []
    const warnings: string[] = []
    let tokensSpent = 0,
      overkillDamage = 0
    for (const [i, event] of events.entries()) {
      const offset = 8 + i * 18
      const available = out[offset]!,
        spent = out[offset + 1]!,
        flags = out[offset + 2]!
      if (
        ![available, spent, flags].every(count) ||
        flags > 3 ||
        spent > available ||
        available > 3
      )
        return null
      const at = new Date(event[0]!).toISOString()
      const playerId = names[event[1]!]!
      const { displayName } = byId.get(playerId)!
      if (flags & 1)
        warnings.push(
          `Unavoidable token waste for ${displayName} between sessions at ${at}`
        )
      if (flags & 2)
        warnings.push(
          `No positive-damage target for ${displayName} at ${at}; holding required spend`
        )
      const actions: PlannerResult['sessions'][number]['actions'] = []
      for (let j = 0; j < spent; j++) {
        const k = offset + 3 + j * 5
        const target = stages[out[k]!]!,
          wraps = out[k + 1]!,
          encounterId = out[k + 2]! as EncounterId
        const expectedDamage = out[k + 3]!,
          appliedDamage = out[k + 4]!
        if (
          !target ||
          !count(wraps) ||
          wraps > loopAdvances ||
          !ids.includes(encounterId) ||
          !(appliedDamage > 0 && appliedDamage <= expectedDamage)
        )
          return null
        const overkill = expectedDamage - appliedDamage
        overkillDamage += overkill
        actions.push({
          type: 'token_attack',
          at,
          playerId,
          stageCode:
            out[k] === 0
              ? initial.encounters[encounterId].stageCode
              : target.stageCode,
          loopIndex:
            out[k] === 0
              ? initial.encounters[encounterId].loopIndex
              : initial.loopIndex + wraps,
          encounterId,
          bossName: target.encounters[encounterId].bossName,
          expectedDamage,
          appliedDamage,
          overkillDamage: overkill
        })
      }
      tokensSpent += spent
      sessions.push({
        at,
        playerId,
        playerDisplayName: displayName,
        tokensAvailable: available,
        tokensSpent: spent,
        tokensHeld: available - spent,
        actions
      })
    }
    if (overkillDamage !== out[4]) return null
    return {
      sessions,
      finalRaidState,
      warnings,
      metrics: {
        tokensSpent,
        overkillDamage,
        bossesDefeated,
        loopAdvances,
        wastedTokens,
        wastedTicks: wastedTokens
      }
    }
  } catch {
    return null
  }
}

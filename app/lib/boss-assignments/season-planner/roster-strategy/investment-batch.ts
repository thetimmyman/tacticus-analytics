import type { SolverWasmModule } from '@/packages/solver-core/src/wasmLoader'
import type { StrengthThresholds } from '@/app/lib/meta/roster-strength'
import type {
  InvestmentDemand,
  InvestmentHeroState,
  InvestmentRecommendation
} from '../roster-strategy-core'

type Member = {
  playerId: string
  displayName: string
  heroStates: InvestmentHeroState[]
}
type Group = { id: number; bosses: Set<string>; rarities: Set<string> }
const states = ['Unknown', 'Weak', 'Suitable', 'Strong'] as const

export function investmentBatch(
  members: Member[],
  demand: InvestmentDemand[],
  limit: number,
  run: SolverWasmModule['investment_scores'] | null,
  normalize: (name: string | null) => string,
  thresholds: (rarity: string | null) => StrengthThresholds,
  describe: (
    hero: InvestmentHeroState,
    state: InvestmentRecommendation['state'],
    entry: InvestmentDemand
  ) => string
): InvestmentRecommendation[] | null {
  if (
    !run ||
    members.length < 2 ||
    demand.length * members.length < 1024 ||
    demand.length > 4096 ||
    members.reduce((n, m) => n + m.heroStates.length, 0) > 16384
  )
    return null
  const groups = new Map<string, Group>()
  const columns = new Map<string | null, number>()
  const gates: number[] = []
  const rows = new Float64Array(demand.length * 3)
  for (const [i, entry] of demand.entries()) {
    const key = normalize(entry.heroName || entry.unitId)
    if (!key) continue
    let group = groups.get(key)
    if (!group) {
      group = { id: groups.size + 1, bosses: new Set(), rarities: new Set() }
      groups.set(key, group)
    }
    group.bosses.add(entry.bossName)
    if (entry.raritySet) group.rarities.add(entry.raritySet)
    let column = columns.get(entry.raritySet)
    if (column === undefined) {
      const {
        source,
        rankThresholds: r,
        abilityMinimums: a
      } = thresholds(entry.raritySet)
      column = 0
      if (source !== 'none') {
        if (!r || !a || gates.length >= 384) return null
        gates.push(
          r.suitable,
          r.strong,
          r.optimal,
          a.suitable,
          a.strong,
          a.optimal
        )
        column = gates.length / 6
      }
      columns.set(entry.raritySet, column)
    }
    rows[i * 3] = group.id
    rows[i * 3 + 1] = column
    // Keep V8 log2 and rounding at the boundary for half-point ties.
    rows[i * 3 + 2] =
      Math.max(0, entry.damageP90) *
      Math.max(1, Math.log2((entry.attackCount ?? 0) + 2))
  }
  const units: number[] = []
  const matches = members.map((member) => {
    const list: { hero: InvestmentHeroState; group: Group; offset: number }[] =
      []
    for (const hero of member.heroStates) {
      const group =
        groups.get(normalize(hero.heroName)) ??
        (hero.unitId && groups.get(normalize(hero.unitId)))
      if (!group) continue
      const category = hero.category?.toLowerCase() ?? ''
      const machine = category === 'mow' || category.includes('machine')
      const a = Number.isFinite(hero.activeAbility) ? hero.activeAbility! : NaN
      const b = Number.isFinite(hero.passiveAbility)
        ? hero.passiveAbility!
        : NaN
      const minimum =
        machine && Number.isNaN(a)
          ? b
          : machine && Number.isNaN(b)
            ? a
            : Math.min(a, b)
      list.push({ hero, group, offset: units.length })
      units.push(
        group.id,
        machine
          ? Infinity
          : Number.isFinite(hero.rankIndex)
            ? hero.rankIndex!
            : NaN,
        minimum
      )
    }
    return list
  })
  if (!units.length) return []
  let scores: Float64Array
  try {
    scores = run(rows, Float64Array.from(gates), Float64Array.from(units))
  } catch {
    return null
  }
  if (!(scores instanceof Float64Array) || scores.length !== units.length)
    return null
  const result: InvestmentRecommendation[] = []
  for (const [i, list] of matches.entries()) {
    const member = members[i]!
    const ranked = []
    for (const { hero, group, offset } of list) {
      const index = scores[offset]!
      const entry = demand[index]
      const state = states[scores[offset + 1]!]
      const priorityScore = Math.round(scores[offset + 2]!)
      if (
        !entry ||
        rows[index * 3] !== group.id ||
        !state ||
        !Number.isFinite(priorityScore) ||
        priorityScore < 0
      )
        return null
      if (priorityScore > 0)
        ranked.push({ hero, group, entry, state, priorityScore })
    }
    ranked.sort(
      (a, b) =>
        b.priorityScore - a.priorityScore ||
        a.hero.heroName.localeCompare(b.hero.heroName)
    )
    for (const { hero, group, entry, state, priorityScore } of ranked.slice(
      0,
      Math.max(0, Math.trunc(limit))
    )) {
      result.push({
        playerId: member.playerId,
        displayName: member.displayName,
        heroName: hero.heroName,
        unitId: hero.unitId,
        state,
        priorityScore,
        bossNames: Array.from(group.bosses).slice(0, 5),
        raritySets: Array.from(group.rarities).slice(0, 5),
        currentRank: hero.rankName,
        currentAbilities: {
          active: hero.activeAbility,
          passive: hero.passiveAbility
        },
        recommendation: describe(hero, state, entry)
      })
    }
  }
  return result
}

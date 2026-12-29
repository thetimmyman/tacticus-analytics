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
type Ranked = {
  hero: InvestmentHeroState
  group: Group
  entry: InvestmentDemand
  state: (typeof states)[number]
  priorityScore: number
  pos: number
}

function compare(a: Ranked, b: Ranked) {
  return (
    b.priorityScore - a.priorityScore ||
    a.hero.heroName.localeCompare(b.hero.heroName) ||
    a.pos - b.pos
  )
}

// Compare distinct spellings once across the roster. Canonically equivalent
// names share a rank so each member's own source order breaks the tie.
function nameOrder(heroes: InvestmentHeroState[]) {
  const ranks = new Map<string, number>()
  for (const hero of heroes) ranks.set(hero.heroName, 0)
  const names = [...ranks.keys()].sort((a, b) => a.localeCompare(b))
  let rank = 0
  for (const [i, name] of names.entries()) {
    if (i && name.localeCompare(names[i - 1]!) !== 0) rank++
    ranks.set(name, rank)
  }
  const order = new Uint32Array(heroes.length)
  for (let i = 0; i < heroes.length; i++)
    order[i] = ranks.get(heroes[i]!.heroName)!
  return order
}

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
  ) => string,
  top?: SolverWasmModule['investment_top'] | null
): InvestmentRecommendation[] | null {
  if (
    (!run && !top) ||
    members.length < 2 ||
    demand.length * members.length < 1024 ||
    demand.length > 4096
  )
    return null
  const size = members.reduce((n, m) => n + m.heroStates.length, 0)
  if (size > 16384) return null
  const groups = new Map<string, Group>()
  const keys = new Map<string | null, string>()
  function keyFor(name: string | null) {
    let key = keys.get(name)
    if (key === undefined) {
      key = normalize(name)
      keys.set(name, key)
    }
    return key
  }
  const columns = new Map<string | null, number>()
  const gates: number[] = []
  const rows = new Float64Array(demand.length * 3)
  for (const [i, entry] of demand.entries()) {
    const key = keyFor(entry.heroName || entry.unitId)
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
    // Keep V8 log2 at the boundary for half-point ties.
    rows[i * 3 + 2] =
      Math.max(0, entry.damageP90) *
      Math.max(1, Math.log2((entry.attackCount ?? 0) + 2))
  }
  const units = new Float64Array(3 * size)
  const matches: InvestmentHeroState[] = []
  const matchedGroups: Group[] = []
  const ends = new Uint32Array(members.length)
  for (const [i, member] of members.entries()) {
    for (const hero of member.heroStates) {
      const group =
        groups.get(keyFor(hero.heroName)) ??
        (hero.unitId && groups.get(keyFor(hero.unitId)))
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
      const k = 3 * matches.length
      matches.push(hero)
      matchedGroups.push(group)
      units[k] = group.id
      units[k + 1] = machine
        ? Infinity
        : Number.isFinite(hero.rankIndex)
          ? hero.rankIndex!
          : NaN
      units[k + 2] = minimum
    }
    ends[i] = matches.length
  }
  if (!matches.length) return []
  const count = Math.max(0, Math.trunc(limit))
  const select =
    top &&
    count >= 1 &&
    count <= 8 &&
    members.length <= 512 &&
    matches.length >= Math.max(512, members.length * 16)
      ? top
      : null
  const packed = units.subarray(0, 3 * matches.length)
  let scores: Float64Array
  try {
    if (select) {
      scores = select(
        rows,
        Float64Array.from(gates),
        packed,
        ends,
        nameOrder(matches),
        count
      )
    } else if (run) {
      scores = run(rows, Float64Array.from(gates), packed)
    } else return null
  } catch {
    return null
  }
  const length = select ? 4 * members.length * count : packed.length
  if (!(scores instanceof Float64Array) || scores.length !== length) return null
  const result: InvestmentRecommendation[] = []
  for (const [i, member] of members.entries()) {
    const start = ends[i - 1] ?? 0
    const end = ends[i]!
    const ranked: Ranked[] = []
    for (let j = 0; j < (select ? count : end - start); j++) {
      const slot = 4 * (i * count + j)
      const pos = select ? scores[slot]! : start + j
      if (select && pos === -1) {
        if (
          scores[slot + 1] !== -1 ||
          scores[slot + 2] !== -1 ||
          scores[slot + 3] !== -1
        )
          return null
        continue
      }
      if (!Number.isInteger(pos) || pos < start || pos >= end) return null
      const hero = matches[pos]!
      const group = matchedGroups[pos]!
      const offset = select ? slot + 1 : 3 * pos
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
      if (!select && priorityScore === 0) continue
      const row = { hero, group, entry, state, priorityScore, pos }
      if (select) {
        const previous = ranked[j - 1]
        if (
          !priorityScore ||
          scores[offset + 2] !== priorityScore ||
          ranked.length !== j ||
          ranked.some((item) => item.pos === pos) ||
          (previous && compare(previous, row) >= 0)
        )
          return null
      }
      ranked.push(row)
    }
    if (!select) ranked.sort(compare)
    for (const { hero, group, entry, state, priorityScore } of ranked.slice(
      0,
      count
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

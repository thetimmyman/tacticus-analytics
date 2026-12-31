import type { SolverWasmModule } from '@tacticus/solver-core/wasmLoader'
import type {
  GlobalThreshold,
  RosterStrengthScore
} from '../services/strength-precedence'
import type { HeroRequirement } from '../meta/roster-strength'
import type { memberRoster } from './member-roster'

type Target = { hero_requirements?: HeroRequirement[]; hero_names?: string[] }
type Roster = ReturnType<typeof memberRoster>['lookup']
type Gate = Pick<
  GlobalThreshold,
  'min_ability_active' | 'min_ability_passive'
> &
  Pick<HeroRequirement, 'min_rank' | 'min_rank_index'>

export function reportThreshold(thresholds: GlobalThreshold[]) {
  return (
    thresholds.find((t) => t.strength_level === 'Strong') ??
    thresholds.find((t) => t.strength_level === 'Suitable') ??
    thresholds[0]
  )
}

function field(value: number | null) {
  if (value == null) return NaN
  if (!Number.isFinite(value)) throw new TypeError('Invalid roster value')
  return value
}

// Construct labels once per requirement, preserving the scalar scorer's wording.
function reasons(gate: Gate, global: boolean) {
  const {
    min_rank: rank,
    min_ability_active: active,
    min_ability_passive: passive
  } = gate
  return [
    undefined,
    global ? 'Unit not in roster' : 'Hero not in roster',
    'Missing rank data',
    global ? `Below ${rank}` : `Rank too low (need ${rank})`,
    'Missing active ability data',
    global ? `Active < ${active}` : `Active ability too low (need ${active})`,
    'Missing passive ability data',
    global
      ? `Passive < ${passive}`
      : `Passive ability too low (need ${passive})`,
    'Missing machine ability data',
    'Machine ability below ' + Math.max(active ?? 0, passive ?? 0)
  ]
}

export async function memberGapBatch(
  rosters: Roster[],
  targets: Target[],
  thresholds: GlobalThreshold[],
  load: () => Promise<SolverWasmModule['member_gaps'] | null>
): Promise<RosterStrengthScore[][] | undefined> {
  const global = !!targets[0]?.hero_names
  const threshold = reportThreshold(thresholds)
  if (global && threshold?.min_rank_index == null) return
  const count = targets.reduce(
    (n, t) => n + (t.hero_requirements ?? t.hero_names ?? []).length,
    0
  )
  if (
    rosters.length * count < 512 ||
    rosters.length * (count + 3 * targets.length) > 1_000_000
  )
    return
  try {
    const batch = await load()
    if (!batch) return
    const columns = new Map<string, number>()
    const gates = new Float64Array(count * 4)
    const ends = [0]
    let cursor = 0
    const groups = targets.map((target) => {
      const items = global ? target.hero_names : target.hero_requirements
      if (!items || (global && target.hero_requirements))
        throw new TypeError('Mixed sources')
      const group = items.map((item) => {
        const heroName = typeof item === 'string' ? item : item.hero_name
        const gate = typeof item === 'string' ? threshold! : item
        const key = heroName.toLowerCase()
        const column = columns.get(key) ?? columns.size
        columns.set(key, column)
        gates.set(
          [
            column,
            field(gate.min_rank_index),
            field(gate.min_ability_active),
            field(gate.min_ability_passive)
          ],
          cursor
        )
        cursor += 4
        return { heroName, labels: reasons(gate, global) }
      })
      ends.push(cursor / 4)
      return group
    })
    const units = new Float64Array(rosters.length * columns.size * 4)
    for (const [i, roster] of rosters.entries()) {
      for (const [name, column] of columns) {
        const unit = roster.get(name)
        if (!unit) continue
        const offset = (i * columns.size + column) * 4
        units[offset] = unit.machine ? 2 : 1
        units[offset + 1] = field(unit.rank)
        units[offset + 2] = field(unit.activeAbility)
        units[offset + 3] = field(unit.passiveAbility)
      }
    }
    const out = batch(
      units,
      gates,
      Uint32Array.from(ends),
      columns.size,
      global
    )
    if (
      !(out instanceof Uint32Array) ||
      out.length !== rosters.length * (count + 3 * targets.length)
    )
      return
    cursor = 0
    return rosters.map(() =>
      groups.map((group) => {
        const passing = out[cursor++]!
        const missing = out[cursor++]!
        const percentage = out[cursor++]!
        const maxScore = group.length
        const failing = maxScore - passing - missing
        if (failing < 0 || percentage > 100)
          throw new RangeError('Invalid totals')
        const details = group.map(({ heroName, labels }) => {
          const code = out[cursor++]!
          if (code > (global ? 9 : 7)) throw new RangeError('Invalid reason')
          return { heroName, passes: code === 0, reason: labels[code] }
        })
        return {
          score: passing,
          maxScore,
          percentage,
          passing,
          failing,
          missing,
          details
        }
      })
    )
  } catch {
    return undefined
  }
}

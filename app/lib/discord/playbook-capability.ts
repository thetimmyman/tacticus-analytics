import type { scoreRosterAgainstPlaybook } from '@/app/lib/services/strength-precedence'

type ScoreArgs = Parameters<typeof scoreRosterAgainstPlaybook>
export type CapabilityPair = { roster: ScoreArgs[0]; sets: ScoreArgs[1][] }
type Batch = (
  heroes: Float64Array,
  requirements: Float64Array,
  ends: Uint32Array,
  pairs: Uint32Array,
  width: number
) => Uint8Array

// Same missing-field semantics as evaluateHeroAgainstPlaybook, without reasons.
function meets(value: number | null, minimum: number | null) {
  return minimum == null || (value != null && !(value < minimum))
}

export function bestPercentage({ roster, sets }: CapabilityPair) {
  let best = 0
  for (const set of sets) {
    if (!set.length) continue
    let passing = 0
    for (const req of set) {
      const hero = roster.get(req.hero_name.toLowerCase())
      if (
        hero &&
        meets(hero.rank, req.min_rank_index) &&
        meets(hero.activeAbility, req.min_ability_active) &&
        meets(hero.passiveAbility, req.min_ability_passive)
      )
        passing++
    }
    best = Math.max(best, Math.round((passing / set.length) * 100))
    if (best === 100) break
  }
  return best
}

function encoded(value: number | null) {
  if (value == null) return NaN
  if (!Number.isFinite(value)) throw new TypeError('Invalid playbook field')
  return value
}

// Share each team’s sets and each roster across all eligible pairs in this guild.
function pack(work: CapabilityPair[], batch: Batch) {
  const names = new Map<string, number>()
  const teams = new Map<CapabilityPair['sets'], [number, number]>()
  const members = new Map<CapabilityPair['roster'], number>()
  const requirements: number[] = []
  const ends: number[] = [0]
  const pairs = new Uint32Array(work.length * 3)
  for (const [i, { roster, sets }] of work.entries()) {
    let range = teams.get(sets)
    if (!range) {
      const start = ends.length - 1
      for (const set of sets) {
        for (const req of set) {
          const name = req.hero_name.toLowerCase()
          const id = names.get(name) ?? names.size
          names.set(name, id)
          requirements.push(
            id,
            encoded(req.min_rank_index),
            encoded(req.min_ability_active),
            encoded(req.min_ability_passive)
          )
        }
        ends.push(requirements.length / 4)
      }
      range = [start, ends.length - 1]
      teams.set(sets, range)
    }
    const member = members.get(roster) ?? members.size
    members.set(roster, member)
    pairs[3 * i] = member
    pairs[3 * i + 1] = range[0]
    pairs[3 * i + 2] = range[1]
  }
  if (members.size * names.size > 1_000_000) return null
  const heroes = new Float64Array(members.size * names.size * 4)
  for (const [roster, member] of members) {
    for (const [name, id] of names) {
      const hero = roster.get(name)
      if (!hero) continue
      const offset = (member * names.size + id) * 4
      heroes[offset] = 1
      heroes[offset + 1] = encoded(hero.rank)
      heroes[offset + 2] = encoded(hero.activeAbility)
      heroes[offset + 3] = encoded(hero.passiveAbility)
    }
  }
  return batch(
    heroes,
    Float64Array.from(requirements),
    Uint32Array.from(ends),
    pairs,
    names.size
  )
}

export async function scoreCapabilities(
  work: CapabilityPair[],
  load: () => Promise<Batch | null>
) {
  let checks = 0
  for (const { sets } of work) {
    for (const set of sets) checks += set.length
    if (checks >= 1024) {
      try {
        const batch = await load()
        const result = batch && pack(work, batch)
        if (
          result instanceof Uint8Array &&
          result.length === work.length &&
          result.every((n) => n <= 100)
        )
          return result
      } catch {
        // Optional solver. Recompute every pair before making role decisions.
      }
      break
    }
  }
  return Uint8Array.from(work, bestPercentage)
}

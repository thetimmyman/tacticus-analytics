import type { HeroCatalog } from '@/app/lib/catalogs/heroes'
import type { TacticusUnit } from '@/app/lib/api/tacticus-client'
import type {
  GlobalThreshold,
  RosterStrengthScore
} from '@/app/lib/services/strength-precedence'
import { normalizeUnitName } from './analysis'

type UnitInput = Pick<TacticusUnit, 'id' | 'name' | 'rank' | 'abilities'>
type MemberUnit = {
  rank: number | null
  activeAbility: number | null
  passiveAbility: number | null
  machine: boolean
}

// Use explicit ability IDs when present, then the same first and second
// positions used by roster snapshots. Machine strength uses the lower of
// its first two available levels and has no hero rank prerequisite.
function scores(unit: UnitInput, machine: boolean): MemberUnit {
  const abilities = Array.isArray(unit.abilities) ? unit.abilities : []
  const levels = abilities.map((item) => item.level).filter(Number.isFinite)
  if (machine) {
    const lower = levels.length ? Math.min(...levels.slice(0, 2)) : null
    return { machine, rank: null, activeAbility: lower, passiveAbility: lower }
  }
  const active = abilities.find((a) => a.id?.toLowerCase().includes('active'))
  const passive = abilities.find((a) => a.id?.toLowerCase().includes('passive'))
  return {
    machine,
    rank: unit.rank ?? null,
    activeAbility:
      active?.level ??
      (passive && passive === abilities[0]
        ? null
        : (abilities[0]?.level ?? null)),
    passiveAbility:
      passive?.level ??
      (active && active === abilities[1] ? null : (abilities[1]?.level ?? null))
  }
}

export function memberRoster(
  heroes: UnitInput[],
  machines: UnitInput[],
  requirements: string[],
  catalog: HeroCatalog
) {
  const byUnit = new Map<string, MemberUnit>()
  const add = (unit: UnitInput, machine: boolean) => {
    const entry =
      catalog.getById(unit.id) ??
      catalog.getByNativeId(unit.id) ??
      catalog.getByName(unit.name)
    const key = normalizeUnitName(entry?.unitId || unit.name || unit.id)
    if (!key) return
    byUnit.set(key, scores(unit, machine || entry?.category === 'mow'))
  }
  for (const unit of heroes) add(unit, false)
  for (const unit of machines) add(unit, true)
  const lookup = new Map<string, MemberUnit>()
  for (const name of requirements) {
    const entry =
      catalog.getByName(name) ??
      catalog.getById(name) ??
      catalog.getByNativeId(name)
    const value = byUnit.get(normalizeUnitName(entry?.unitId || name))
    if (value) lookup.set(name.toLowerCase(), value)
  }
  const machineCount = Array.from(byUnit.values()).filter(
    (entry) => entry.machine
  ).length
  return { lookup, heroCount: byUnit.size - machineCount, machineCount }
}

function machineCheck(unit: MemberUnit, threshold: GlobalThreshold) {
  const minimum = Math.max(
    threshold.min_ability_active ?? 0,
    threshold.min_ability_passive ?? 0
  )
  if (unit.activeAbility === null)
    return { passes: false, reason: 'Missing machine ability data' }
  if (unit.activeAbility < minimum)
    return { passes: false, reason: 'Machine ability below ' + minimum }
  return { passes: true, reason: undefined }
}

const evaluateHeroAgainstThresholdWithReason = (
  heroRank: number | null,
  heroActiveAbility: number | null,
  heroPassiveAbility: number | null,
  threshold: GlobalThreshold
) => {
  if (heroRank == null) return { passes: false, reason: 'Missing rank data' }
  if (heroRank < threshold.min_rank_index) {
    return { passes: false, reason: `Below ${threshold.min_rank}` }
  }

  if (threshold.min_ability_active != null) {
    if (heroActiveAbility == null)
      return { passes: false, reason: 'Missing active ability data' }
    if (heroActiveAbility < threshold.min_ability_active) {
      return {
        passes: false,
        reason: `Active < ${threshold.min_ability_active}`
      }
    }
  }

  if (threshold.min_ability_passive != null) {
    if (heroPassiveAbility == null)
      return { passes: false, reason: 'Missing passive ability data' }
    if (heroPassiveAbility < threshold.min_ability_passive) {
      return {
        passes: false,
        reason: `Passive < ${threshold.min_ability_passive}`
      }
    }
  }

  return { passes: true }
}

export const scoreRosterAgainstThresholds = (
  roster: Map<string, MemberUnit>,
  heroNames: string[],
  thresholds: GlobalThreshold[]
): RosterStrengthScore => {
  const strongThreshold =
    thresholds.find((t) => t.strength_level === 'Strong') ||
    thresholds.find((t) => t.strength_level === 'Suitable') ||
    thresholds[0] ||
    null

  const details: RosterStrengthScore['details'] = []
  let passing = 0
  let failing = 0
  let missing = 0

  for (const heroName of heroNames) {
    const heroData = roster.get(heroName.toLowerCase())

    if (!heroData) {
      missing++
      details.push({ heroName, passes: false, reason: 'Unit not in roster' })
      continue
    }

    if (!strongThreshold) {
      failing++
      details.push({ heroName, passes: false, reason: 'No global threshold' })
      continue
    }

    const result = heroData.machine
      ? machineCheck(heroData, strongThreshold)
      : evaluateHeroAgainstThresholdWithReason(
          heroData.rank,
          heroData.activeAbility,
          heroData.passiveAbility,
          strongThreshold
        )

    if (result.passes) {
      passing++
    } else {
      failing++
    }

    details.push({ heroName, passes: result.passes, reason: result.reason })
  }

  const total = heroNames.length
  const score = passing
  const maxScore = total
  const percentage = total > 0 ? Math.round((passing / total) * 100) : 0

  return { score, maxScore, percentage, passing, failing, missing, details }
}

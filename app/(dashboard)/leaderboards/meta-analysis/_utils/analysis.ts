import type {
  RecommendedTeam,
  TeamComposition
} from '@tacticus/app-core/meta-analysis.types'
import {
  RARITY_HIERARCHY,
  getRarityPrefix,
  type Rarity
} from '@tacticus/app-core/rarity-utils'
import type { BossAnalysis } from '../_types'

export type Selection = {
  categories: string[]
  rarities: Rarity[]
  stage: string
  encounter: number
  includeSinglePass: boolean
  view: 'picks' | 'lineups'
}
export type Encounter = Pick<
  BossAnalysis,
  'rarity' | 'set' | 'bossName' | 'levelString' | 'encounterId' | 'bossType'
>

export const defaultRarities: Rarity[] = ['Mythic', 'Legendary']
export const nameForEncounter = (id: number) =>
  id === 0 ? 'Main boss' : 'Prime ' + id
export const labelForStage = (rarity: string, set: number) =>
  getRarityPrefix(rarity) + (set + 1)
export const keyFor = (stage: string, id: number) => stage + '-' + id
export const catalogKey = (enemy: Encounter) =>
  keyFor(enemy.levelString, enemy.encounterId)

export function readSelection(params: URLSearchParams): Selection {
  const rarityList = (params.get('rarity') ?? '').split(',')
  const chosen = RARITY_HIERARCHY.filter((rarity) =>
    rarityList.includes(rarity)
  )
  const rarities = chosen.length ? chosen : [...defaultRarities]
  const code = (params.get('stage') ?? params.get('level') ?? '').toUpperCase()
  const valid = RARITY_HIERARCHY.find((r) =>
    [0, 1, 2, 3, 4].some((i) => labelForStage(r, i) === code)
  )
  if (valid && !rarities.includes(valid)) rarities.push(valid)
  const opponent = params.get('encounter')
  return {
    categories: [...new Set(params.getAll('category').filter(Boolean))],
    rarities,
    stage: valid ? code : 'all',
    encounter: opponent === '1' || opponent === '2' ? Number(opponent) : 0,
    includeSinglePass: params.get('firstPass') === '1',
    view: params.get('view') === 'lineups' ? 'lineups' : 'picks'
  }
}
export function selectionURL(original: URL, choice: Selection) {
  const url = new URL(original.href)
  const params = url.searchParams
  params.delete('level')
  params.delete('category')
  for (const name of choice.categories) params.append('category', name)
  const rarity = RARITY_HIERARCHY.filter((r) =>
    choice.rarities.includes(r)
  ).join(',')
  const values = {
    stage: choice.stage === 'all' ? '' : choice.stage,
    rarity: rarity === defaultRarities.join(',') ? '' : rarity,
    encounter: choice.encounter ? String(choice.encounter) : '',
    firstPass: choice.includeSinglePass ? '1' : '',
    view: choice.view === 'picks' ? '' : 'lineups'
  }
  for (const [key, value] of Object.entries(values)) {
    if (value) params.set(key, value)
    else params.delete(key)
  }
  return url.pathname + url.search + url.hash
}

export function compareStages(
  a: { rarity: string; set: number; encounterId?: number },
  b: { rarity: string; set: number; encounterId?: number }
) {
  return (
    RARITY_HIERARCHY.indexOf(a.rarity as Rarity) -
      RARITY_HIERARCHY.indexOf(b.rarity as Rarity) ||
    b.set - a.set ||
    (a.encounterId ?? 0) - (b.encounterId ?? 0)
  )
}

// The raid directory knows single-pass stages. Recommendations can contain
// additional global encounters. Either source can be useful on its own.
export function encounters(
  directory: Record<string, string>,
  picks: RecommendedTeam[],
  rarities: Rarity[]
): Encounter[] {
  const globalNames = new Map(
    picks.map((row) => [
      keyFor(labelForStage(row.rarity, row.set), row.encounterId ?? 0),
      row.bossName
    ])
  )
  const result: Encounter[] = []
  for (const rarity of rarities) {
    for (let set = 0; set < 5; set++) {
      const levelString = labelForStage(rarity, set)
      for (const encounterId of [0, 1, 2]) {
        const name =
          directory[
            rarity + '-' + set + (encounterId ? '-side' + encounterId : '')
          ] || globalNames.get(keyFor(levelString, encounterId))
        if (typeof name !== 'string' || !name.trim()) continue
        result.push({
          rarity,
          set,
          levelString,
          bossName: name.trim(),
          encounterId,
          bossType:
            encounterId === 0
              ? 'main'
              : encounterId === 1
                ? 'side-left'
                : 'side-right'
        })
      }
    }
  }
  return result.sort(compareStages)
}

export function categoryLabels(row: TeamComposition): string[] {
  const categories = (row.categories ?? []).map((s) => s.trim()).filter(Boolean)
  return categories.length
    ? [...new Set(categories)]
    : [row.category?.trim() || 'Other']
}
export function inCategories(row: TeamComposition, selected: Set<string>) {
  return (
    selected.size === 0 ||
    categoryLabels(row).some((value) => selected.has(value))
  )
}
export function variation(row: TeamComposition) {
  if (row.observed) return row.observed.variation
  // Older recommendation payloads use 0/Medium when the source had no CV.
  if (row.stabilityScore === 0 && row.stabilityRank === 'Medium') return null
  return Number.isFinite(row.coefficientOfVariation)
    ? row.coefficientOfVariation
    : null
}
export function knownStability(row: TeamComposition) {
  return variation(row) == null || !Number.isFinite(row.stabilityScore)
    ? null
    : row.stabilityScore
}
export function reportedCount(
  row: TeamComposition,
  what: 'players' | 'guilds'
) {
  if (row.observed) return row.observed[what]
  const count = what === 'players' ? row.playerCount : row.guildCount
  return count > 0 ? count : null
}

export function assessCategories(
  categories: string[],
  rows: TeamComposition[]
) {
  return Array.from(new Set(categories)).flatMap((category) => {
    let attacks = 0,
      count = 0,
      damage = 0,
      stabilitySum = 0,
      knownAttacks = 0
    for (const row of rows) {
      if (
        !categoryLabels(row).includes(category) ||
        row.battlesCount <= 0 ||
        !Number.isFinite(row.avgDamage)
      )
        continue
      attacks += row.battlesCount
      damage += row.battlesCount * row.avgDamage
      count++
      const score = knownStability(row)
      if (score !== null) {
        stabilitySum += score * row.battlesCount
        knownAttacks += row.battlesCount
      }
    }
    return attacks
      ? [
          {
            category,
            count,
            attacks,
            avgDamage: damage / attacks,
            stability: knownAttacks ? stabilitySum / knownAttacks : null,
            knownAttacks
          }
        ]
      : []
  })
}

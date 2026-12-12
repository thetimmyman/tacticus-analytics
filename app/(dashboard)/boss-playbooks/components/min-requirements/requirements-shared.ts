import type { HeroRequirement } from '@/app/lib/meta/roster-strength'
import type { MetaTeam } from '@/app/hooks/useMetaTeams'

export type RaidTeam = {
  team_hash: string | null
  team_composition: string | null
  meta_team: string | null
  meta_team_id?: string | null
  rarity_set: string | null
  damage_p90?: number | null
}

export type RequirementEntry = {
  id: string
  boss_id: string
  difficulty: string | null
  meta_team_id: string | null
  team_name: string | null
  hero_requirements: HeroRequirement[]
  overall_notes: string | null
  is_verified: boolean
  updated_at?: string | null
  guild_code?: string | null
  cluster_code?: string | null
}

export const RARITY_OPTIONS = [
  'Common',
  'Uncommon',
  'Rare',
  'Epic',
  'Legendary',
  'Mythic'
]

// "Hero1, Hero2, Hero3 + MOW" → hero names.
export const parseTeamComposition = (
  composition: string | null | undefined
): string[] => {
  if (!composition) return []
  const parts = composition.split(' + ')
  const heroPart = parts[0] || ''
  const mowPart = parts[1]?.trim() || null
  const heroes = heroPart
    .split(',')
    .map((hero) => hero.trim())
    .filter(Boolean)
  if (mowPart) {
    heroes.push(mowPart)
  }
  return heroes
}

export type Scope = 'guild' | 'cluster' | 'global'
export const scopeLabel = {
  guild: 'Guild',
  cluster: 'Cluster',
  global: 'Global'
}
export const scopeFor = (entry: RequirementEntry): Scope =>
  entry.guild_code ? 'guild' : entry.cluster_code ? 'cluster' : 'global'

export type Requirements = {
  requirements: RequirementEntry[]
  guild_requirements: RequirementEntry[]
  user_guild_code: string | null
  shared_scope: 'cluster' | 'global'
}

export const levelFields = [
  { key: 'min_stars', label: 'Stars', max: 14 },
  { key: 'min_ability_active', label: 'Active', max: null },
  { key: 'min_ability_passive', label: 'Passive', max: null },
  { key: 'min_ability_mythic', label: 'Mythic', max: 4 }
] as const
type LevelKey = (typeof levelFields)[number]['key']

// Numeric fields stay as text until the whole draft validates. A cleared
// minimum must stay distinct from a deliberate zero.
export type HeroDraft = Omit<HeroRequirement, LevelKey> &
  Record<LevelKey, string> & { key: string }
export type TeamDraft = {
  teamId: string | null
  name: string
  scope: Scope
  difficulty: string | null
  heroes: HeroDraft[]
  notes: string
  verified: boolean
  source?: RequirementEntry
}

let nextHero = 0
export function draftHero(name: string, existing?: HeroRequirement): HeroDraft {
  return {
    key: 'unit-' + ++nextHero,
    hero_name: name,
    min_rank: existing?.min_rank ?? null,
    min_rank_index: existing?.min_rank_index ?? null,
    min_rarity: existing?.min_rarity ?? null,
    min_stars: String(existing?.min_stars ?? ''),
    min_ability_active: String(existing?.min_ability_active ?? ''),
    min_ability_passive: String(existing?.min_ability_passive ?? ''),
    min_ability_mythic: String(existing?.min_ability_mythic ?? ''),
    notes: existing?.notes ?? null
  }
}

export const heroKey = (name: string) => name.trim().toLowerCase()
export function missingNames(heroes: HeroDraft[], names: string[]) {
  const added = new Set(heroes.map((hero) => heroKey(hero.hero_name)))
  return names.filter((name) => {
    const key = heroKey(name)
    if (!key || added.has(key)) return false
    added.add(key)
    return true
  })
}

export function teamDraft(
  scope: Scope,
  team?: MetaTeam,
  source?: RequirementEntry
): TeamDraft {
  return {
    teamId: source?.meta_team_id ?? team?.id ?? null,
    name: source?.team_name ?? team?.team_name ?? '',
    scope,
    source,
    difficulty: source?.difficulty ?? null,
    heroes: source
      ? source.hero_requirements.map((hero) =>
          draftHero(hero.hero_name ?? '', hero)
        )
      : missingNames([], team?.trigger_heroes ?? []).map((name) =>
          draftHero(name)
        ),
    notes: source?.overall_notes ?? '',
    verified: Boolean(source?.is_verified)
  }
}

export function heroError(hero: HeroDraft, heroes: HeroDraft[]) {
  const name = heroKey(hero.hero_name)
  if (!name)
    return {
      field: 'hero_name',
      message: 'Enter a hero name or remove this row.'
    }
  if (
    heroes.some(
      (other) => other.key !== hero.key && heroKey(other.hero_name) === name
    )
  ) {
    return { field: 'hero_name', message: 'This hero is already in this team.' }
  }
  for (const { key, label, max } of levelFields) {
    const text = hero[key]
    if (
      text !== '' &&
      (!/^\d+$/.test(text) ||
        !Number.isSafeInteger(Number(text)) ||
        (max !== null && Number(text) > max))
    ) {
      return {
        field: key,
        message:
          label +
          (max === null
            ? ' must be a whole number of 0 or more.'
            : ' must be a whole number from 0 to ' + max + '.')
      }
    }
  }
  return null
}

const minimum = (text: string) => (text === '' ? null : Number(text))
export function finalHero(hero: HeroDraft): HeroRequirement {
  return {
    hero_name: hero.hero_name.trim(),
    min_rank: hero.min_rank,
    min_rank_index: hero.min_rank_index,
    min_rarity: hero.min_rarity,
    min_stars: minimum(hero.min_stars),
    min_ability_active: minimum(hero.min_ability_active),
    min_ability_passive: minimum(hero.min_ability_passive),
    min_ability_mythic: minimum(hero.min_ability_mythic),
    notes: hero.notes?.trim() || null
  }
}

export function requirementPayload(draft: TeamDraft, guild: string | null) {
  return {
    meta_team_id: draft.teamId,
    team_name: draft.name || null,
    difficulty: draft.difficulty,
    hero_requirements: draft.heroes.map(finalHero),
    overall_notes: draft.notes.trim(),
    is_verified: draft.verified,
    guild_specific: draft.scope === 'guild',
    expected_scope: draft.scope,
    expected_guild_code: guild
  }
}

import { Errors } from '@/app/lib/errors/AppError'

export type SavedTeamTier = 'core' | 'secondary' | 'tertiary'

export interface SavedTeamHero {
  unitId: string
  tier: SavedTeamTier
}

/** A member's own saved custom team as the API returns it. */
export interface SavedTeam {
  id: string
  name: string
  heroes: SavedTeamHero[]
  updatedAt: string
}

export interface SavedTeamRow {
  id: string
  name: string
  heroes: unknown
  updated_at: string
}

/** Columns the API reads; the owner column is never returned. */
export const SAVED_TEAM_COLUMNS = 'id, name, heroes, updated_at'

export const MAX_SAVED_TEAMS = 30
export const MAX_SAVED_HEROES = 15
export const MAX_SAVED_NAME_LENGTH = 80
const MAX_UNIT_ID_LENGTH = 128

const TIERS: ReadonlySet<string> = new Set(['core', 'secondary', 'tertiary'])
const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** Resolves a client hero id to the catalog's own id, or null when unknown. */
export type HeroIdResolver = (unitId: string) => string | null

export interface SavedTeamInput {
  name?: string
  heroes?: SavedTeamHero[]
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

export function parseSavedTeamId(value: unknown): string {
  const id = typeof value === 'string' ? value.trim() : ''
  if (!UUID_PATTERN.test(id)) {
    throw Errors.validation('Team id must be a UUID', { field: 'id' })
  }
  return id.toLowerCase()
}

function parseHeroes(value: unknown, resolve: HeroIdResolver): SavedTeamHero[] {
  if (!Array.isArray(value) || value.length === 0) {
    throw Errors.validation('At least one hero is required', {
      field: 'heroes'
    })
  }
  if (value.length > MAX_SAVED_HEROES) {
    throw Errors.validation(`At most ${MAX_SAVED_HEROES} heroes`, {
      field: 'heroes'
    })
  }

  const seen = new Set<string>()
  const heroes: SavedTeamHero[] = []
  for (const entry of value) {
    if (!isRecord(entry)) {
      throw Errors.validation('Every hero must be an object', {
        field: 'heroes'
      })
    }
    const rawId = typeof entry.unitId === 'string' ? entry.unitId.trim() : ''
    if (!rawId || rawId.length > MAX_UNIT_ID_LENGTH) {
      throw Errors.validation('Every hero needs a valid unitId', {
        field: 'heroes'
      })
    }
    const tier = typeof entry.tier === 'string' ? entry.tier : ''
    if (!TIERS.has(tier)) {
      throw Errors.validation('Hero tier must be core, secondary or tertiary', {
        field: 'heroes'
      })
    }
    const unitId = resolve(rawId)
    if (!unitId) {
      throw Errors.validation('Unknown hero', { field: 'heroes' })
    }
    if (seen.has(unitId)) {
      throw Errors.validation('A hero can be listed once', { field: 'heroes' })
    }
    seen.add(unitId)
    heroes.push({ unitId, tier: tier as SavedTeamTier })
  }
  return heroes
}

/**
 * Validates a create or update body. Only the listed fields are read; an
 * owner or id field in the body is never taken from it. A create needs a name
 * and heroes; an update needs at least one changed field.
 */
export function parseSavedTeamBody(
  value: unknown,
  mode: 'create' | 'update',
  resolve: HeroIdResolver
): SavedTeamInput {
  if (!isRecord(value)) {
    throw Errors.validation('Request body must be a JSON object')
  }
  const input: SavedTeamInput = {}

  if (value.name !== undefined || mode === 'create') {
    const name = typeof value.name === 'string' ? value.name.trim() : ''
    if (!name || name.length > MAX_SAVED_NAME_LENGTH) {
      throw Errors.validation(
        `Team name is required and must be at most ${MAX_SAVED_NAME_LENGTH} characters`,
        { field: 'name' }
      )
    }
    input.name = name
  }

  if (value.heroes !== undefined || mode === 'create') {
    input.heroes = parseHeroes(value.heroes, resolve)
  }

  if (mode === 'update' && Object.keys(input).length === 0) {
    throw Errors.validation('At least one team field is required')
  }
  return input
}

function readHeroes(value: unknown): SavedTeamHero[] {
  if (!Array.isArray(value)) return []
  const heroes: SavedTeamHero[] = []
  for (const entry of value) {
    if (!isRecord(entry)) continue
    const { unitId, tier } = entry
    if (typeof unitId !== 'string' || typeof tier !== 'string') continue
    if (!TIERS.has(tier)) continue
    heroes.push({ unitId, tier: tier as SavedTeamTier })
  }
  return heroes
}

export function toSavedTeam(row: SavedTeamRow): SavedTeam {
  return {
    id: row.id,
    name: row.name,
    heroes: readHeroes(row.heroes),
    updatedAt: row.updated_at
  }
}

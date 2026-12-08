import { Errors } from '@/app/lib/errors/AppError'

export type PersonalTeamSide = 'offense' | 'defense'
export type PersonalHeroRole = 'core' | 'flex' | 'mow'

export interface PersonalTeamHero {
  unitId: string
  role: PersonalHeroRole
}

/** A member's own team as the API returns it. */
export interface PersonalTeam {
  id: string
  side: PersonalTeamSide
  name: string
  priority: number | null
  notes: string | null
  heroes: PersonalTeamHero[]
  /** 1-based place on the defence line; null when not on it. */
  linePosition: number | null
  updatedAt: string
}

export interface PersonalTeamRow {
  id: string
  side: string
  name: string
  priority: number | null
  notes: string | null
  heroes: unknown
  line_position: number | null
  updated_at: string
}

/** Columns the API reads; the owner column is never returned. */
export const PERSONAL_TEAM_COLUMNS =
  'id, side, name, priority, notes, heroes, line_position, updated_at'

export const MAX_TEAMS_PER_SIDE = 20
export const DEFENCE_LINE_SLOTS = 5
export const MAX_HEROES = 15
export const MAX_CORE_HEROES = 5
export const MAX_NAME_LENGTH = 80
export const MAX_NOTES_LENGTH = 500
const MAX_UNIT_ID_LENGTH = 128

const HERO_ROLES: ReadonlySet<string> = new Set(['core', 'flex', 'mow'])
const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** Resolves a client hero id to the catalog's own id, or null when unknown. */
export type HeroIdResolver = (unitId: string) => string | null

export interface PersonalTeamInput {
  side?: PersonalTeamSide
  name?: string
  priority?: number | null
  notes?: string | null
  heroes?: PersonalTeamHero[]
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

export function parseTeamId(value: unknown): string {
  const id = typeof value === 'string' ? value.trim() : ''
  if (!UUID_PATTERN.test(id)) {
    throw Errors.validation('Team id must be a UUID', { field: 'id' })
  }
  return id.toLowerCase()
}

function parseHeroes(
  value: unknown,
  resolve: HeroIdResolver
): PersonalTeamHero[] {
  if (!Array.isArray(value) || value.length === 0) {
    throw Errors.validation('At least one hero is required', {
      field: 'heroes'
    })
  }
  if (value.length > MAX_HEROES) {
    throw Errors.validation(`At most ${MAX_HEROES} heroes (including MoW)`, {
      field: 'heroes'
    })
  }

  const seen = new Set<string>()
  const heroes: PersonalTeamHero[] = []
  let cores = 0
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
    const role = typeof entry.role === 'string' ? entry.role : ''
    if (!HERO_ROLES.has(role)) {
      throw Errors.validation('Hero role must be core, flex or mow', {
        field: 'heroes'
      })
    }
    const unitId = resolve(rawId)
    if (!unitId) {
      throw Errors.validation('Unknown hero', { field: 'heroes' })
    }
    if (seen.has(unitId)) {
      throw Errors.validation('A hero can be listed once', {
        field: 'heroes'
      })
    }
    if (role === 'core' && ++cores > MAX_CORE_HEROES) {
      throw Errors.validation(
        `At most ${MAX_CORE_HEROES} core heroes are allowed`,
        { field: 'heroes' }
      )
    }
    seen.add(unitId)
    heroes.push({ unitId, role: role as PersonalHeroRole })
  }
  return heroes
}

/**
 * Validates a create or update body. Only the listed fields are read; an
 * owner, guild or id field in the body is never taken from it. A create needs
 * a side, a name and heroes; an update needs at least one changed field and
 * cannot change the side.
 */
export function parsePersonalTeamBody(
  value: unknown,
  mode: 'create' | 'update',
  resolve: HeroIdResolver
): PersonalTeamInput {
  if (!isRecord(value)) {
    throw Errors.validation('Request body must be a JSON object')
  }
  const input: PersonalTeamInput = {}

  if (mode === 'create') {
    if (value.side !== 'offense' && value.side !== 'defense') {
      throw Errors.validation('Side must be offense or defense', {
        field: 'side'
      })
    }
    input.side = value.side
  } else if (value.side !== undefined) {
    throw Errors.validation('A team cannot change side', { field: 'side' })
  }

  if (value.name !== undefined || mode === 'create') {
    const name = typeof value.name === 'string' ? value.name.trim() : ''
    if (!name || name.length > MAX_NAME_LENGTH) {
      throw Errors.validation(
        `Team name is required and must be at most ${MAX_NAME_LENGTH} characters`,
        { field: 'name' }
      )
    }
    input.name = name
  }

  if (value.priority !== undefined) {
    const priority = value.priority
    if (
      priority !== null &&
      (typeof priority !== 'number' ||
        !Number.isInteger(priority) ||
        priority < 1 ||
        priority > 99)
    ) {
      throw Errors.validation('Priority must be an integer from 1 to 99', {
        field: 'priority'
      })
    }
    input.priority = priority
  }

  if (value.notes !== undefined) {
    if (value.notes !== null && typeof value.notes !== 'string') {
      throw Errors.validation('Notes must be text or null', { field: 'notes' })
    }
    const notes = value.notes?.trim() || null
    if (notes !== null && notes.length > MAX_NOTES_LENGTH) {
      throw Errors.validation(
        `Notes must be at most ${MAX_NOTES_LENGTH} characters`,
        { field: 'notes' }
      )
    }
    input.notes = notes
  }

  if (value.heroes !== undefined || mode === 'create') {
    input.heroes = parseHeroes(value.heroes, resolve)
  }

  if (mode === 'update' && Object.keys(input).length === 0) {
    throw Errors.validation('At least one team field is required')
  }
  return input
}

/** The ordered team ids of a defence-line replacement body. */
export function parseLineBody(value: unknown): string[] {
  if (!isRecord(value) || !Array.isArray(value.teamIds)) {
    throw Errors.validation('teamIds must be a list of team ids', {
      field: 'teamIds'
    })
  }
  if (value.teamIds.length > DEFENCE_LINE_SLOTS) {
    throw Errors.validation(
      `A defence line holds at most ${DEFENCE_LINE_SLOTS} teams`,
      { field: 'teamIds' }
    )
  }
  const ids = value.teamIds.map(parseTeamId)
  if (new Set(ids).size !== ids.length) {
    throw Errors.validation('A team can be on the defence line once', {
      field: 'teamIds'
    })
  }
  return ids
}

function readHeroes(value: unknown): PersonalTeamHero[] {
  if (!Array.isArray(value)) return []
  const heroes: PersonalTeamHero[] = []
  for (const entry of value) {
    if (!isRecord(entry)) continue
    const { unitId, role } = entry
    if (typeof unitId !== 'string' || typeof role !== 'string') continue
    if (!HERO_ROLES.has(role)) continue
    heroes.push({ unitId, role: role as PersonalHeroRole })
  }
  return heroes
}

export function toPersonalTeam(row: PersonalTeamRow): PersonalTeam {
  return {
    id: row.id,
    side: row.side === 'defense' ? 'defense' : 'offense',
    name: row.name,
    priority: row.priority,
    notes: row.notes,
    heroes: readHeroes(row.heroes),
    linePosition: row.line_position,
    updatedAt: row.updated_at
  }
}

/** The defence line in order: teams with a position, lowest first. */
export function defenceLine(teams: readonly PersonalTeam[]): PersonalTeam[] {
  return teams
    .filter((team) => team.side === 'defense' && team.linePosition !== null)
    .sort((a, b) => (a.linePosition ?? 0) - (b.linePosition ?? 0))
}

/** Moves one id by `delta` places; returns the same order when it cannot move. */
export function moveInLine(
  ids: readonly string[],
  id: string,
  delta: -1 | 1
): string[] {
  const from = ids.indexOf(id)
  const to = from + delta
  if (from < 0 || to < 0 || to >= ids.length) return [...ids]
  const next = [...ids]
  const moved = next[from]
  const swapped = next[to]
  if (moved === undefined || swapped === undefined) return [...ids]
  next[from] = swapped
  next[to] = moved
  return next
}

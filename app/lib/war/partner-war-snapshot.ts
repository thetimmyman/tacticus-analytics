import { z } from 'zod'
import {
  GW_SEASON_ANCHOR_SEASON,
  GW_SEASON_ANCHOR_START_MS,
  GW_SEASON_CADENCE_MS,
  GW_WAR_SLOT_OFFSETS_MS
} from '@tacticus/app-core/gw-season'
import type { serviceDb } from '@/app/lib/db'

export const PARTNER_WAR_ATTEMPTS_SCHEMA_VERSION = 2
export const PARTNER_WAR_ATTEMPTS_MAX_LIMIT = 500
export const PARTNER_WAR_ATTEMPTS_MAX_OFFSET = 500_000

const ACTIVE_WAR_LOOKBACK_DAYS = 14
const FINAL_WAR_DURATION_AND_BUFFER_MS = 2.5 * 24 * 60 * 60 * 1000
const CACHE_TTL_MS = 5 * 60 * 1000
const MATCH_PAGE_SIZE = 1000
const CONFLICT_WAR_CHUNK_SIZE = 5
const CONFLICT_PAGE_SIZE = 10_000
const CATALOG_ID_RE = /^[A-Za-z][A-Za-z0-9_]{0,127}$/

const knownSmallInt = z.number().int().min(0).max(255).nullable()
const knownHp = z.number().int().min(0).max(100_000_000).nullable()
const catalogId = z.string().regex(CATALOG_ID_RE)

const heroUnitSchema = z
  .object({
    id: catalogId,
    rank: knownSmallInt,
    xpLevel: knownSmallInt,
    starLevel: knownSmallInt,
    progressionIndex: knownSmallInt,
    activeAbilityLevel: knownSmallInt,
    passiveAbilityLevel: knownSmallInt,
    startHpBefore: knownHp,
    remainingHpBefore: knownHp,
    startHpAfter: knownHp,
    remainingHpAfter: knownHp
  })
  .strict()

const buffSchema = z
  .object({
    scope: catalogId,
    abilityId: catalogId
  })
  .strict()

const boardSchema = z.discriminatedUnion('evidence', [
  z.object({ evidence: z.literal('unknown'), id: z.null() }).strict(),
  z
    .object({ evidence: z.literal('retained_zone_board'), id: catalogId })
    .strict()
])

export const partnerWarAttemptSchema = z
  .object({
    warRound: z.number().int().min(1).max(6).nullable(),
    battlefieldLevel: z.number().int().min(1).max(5).nullable(),
    zoneType: catalogId.nullable(),
    board: boardSchema,
    attacker: z.array(heroUnitSchema).max(5),
    defender: z.array(heroUnitSchema).max(5),
    attackerMachine: catalogId.nullable(),
    defenderMachine: catalogId.nullable(),
    attempt: z.number().int().min(1).max(10_000).nullable(),
    attemptDebuff: z.number().int().min(0).max(1000).nullable(),
    buffs: z.array(buffSchema).max(32),
    outcome: z.enum(['capture', 'no_capture', 'unknown']),
    score: z.number().int().min(0).max(1_000_000).nullable()
  })
  .strict()

export type PartnerWarAttempt = z.infer<typeof partnerWarAttemptSchema>

export interface PartnerWarSeasonSummary {
  season: number
  schemaVersion: typeof PARTNER_WAR_ATTEMPTS_SCHEMA_VERSION
  wars: number
  totalAttempts: number
  battlefieldLevels: number[]
}

export interface PartnerWarAttemptsPage {
  schemaVersion: typeof PARTNER_WAR_ATTEMPTS_SCHEMA_VERSION
  season: number
  totalAttempts: number
  offset: number
  limit: number
  nextOffset: number | null
  attempts: PartnerWarAttempt[]
}

interface SeasonIndexEntry {
  summary: PartnerWarSeasonSummary
  canonicalWarIds: string[]
  duplicateMatchIds: string[]
  matchRoundById: Map<string, number | null>
}

interface PostgrestError {
  code?: string
  message: string
}

interface PostgrestResponse<Row> {
  data: Row[] | null
  count: number | null
  error: PostgrestError | null
}

interface QueryBuilder<Row> extends PromiseLike<PostgrestResponse<Row>> {
  select(
    columns: string,
    options?: { count?: 'exact'; head?: boolean }
  ): QueryBuilder<Row>
  eq(column: string, value: string | number | boolean): QueryBuilder<Row>
  gt(column: string, value: number): QueryBuilder<Row>
  gte(column: string, value: string): QueryBuilder<Row>
  in(column: string, values: string[]): QueryBuilder<Row>
  not(column: string, operator: string, value: unknown): QueryBuilder<Row>
  order(column: string, options?: { ascending?: boolean }): QueryBuilder<Row>
  range(from: number, to: number): QueryBuilder<Row>
}

interface PartnerQueryClient {
  from<Row>(table: string): QueryBuilder<Row>
}

interface RawMatchRow {
  id: string
  war_id: string
  guild_code: string
  war_season: number | null
  battlefield_level: number | null
  war_number: number | string | null
}

interface ActiveMatchRow {
  war_season: number | null
}

interface RawBattleRow {
  id: string
  zone_id: string | null
  attempt_number: number | null
  attempt_result: string | null
  score_earned: number | null
  attempt_debuff: number | null
  zone_type: string | null
  buffs: unknown
  attacker_units_json: unknown
  defender_units_json: unknown
  attacker_mow: string | null
  defender_mow: string | null
  guild_war_matches:
    | { id: string; war_season: number; battlefield_level: number | null }
    | Array<{
        id: string
        war_season: number
        battlefield_level: number | null
      }>
    | null
  guild_war_zones:
    { board_id: string | null } | Array<{ board_id: string | null }> | null
}

interface RawConflictRow {
  zone_row_id: string | null
}

const MATCH_SELECT =
  'id, war_id, guild_code, war_season, battlefield_level, war_number:raw_loki_data->warNumber'

const BATTLE_SELECT = [
  'id',
  'zone_id',
  'attempt_number',
  'attempt_result',
  'score_earned',
  'attempt_debuff',
  'zone_type',
  'buffs',
  'attacker_units_json',
  'defender_units_json',
  'attacker_mow:battle_summary->attacker->machineOfWar->>unitId',
  'defender_mow:battle_summary->defender->machineOfWar->>unitId',
  'guild_war_matches!inner(id, war_season, battlefield_level)',
  'guild_war_zones(board_id)'
].join(', ')

function asQueryClient(
  supabase: ReturnType<typeof serviceDb>
): PartnerQueryClient {
  return supabase as unknown as PartnerQueryClient
}

function firstRelation<T>(value: T | T[] | null | undefined): T | null {
  if (Array.isArray(value)) return value[0] ?? null
  return value ?? null
}

function isMissingRelationError(error: PostgrestError): boolean {
  return (
    error.code === 'PGRST205' ||
    error.code === '42P01' ||
    /does not exist|could not find the table/i.test(error.message)
  )
}

/** Affirmative calendar check so between-round gaps never expose an unfinished season. */
export function isGwSeasonCompleted(
  season: number,
  nowMs: number = Date.now()
): boolean {
  const lastSlotOffset =
    GW_WAR_SLOT_OFFSETS_MS[GW_WAR_SLOT_OFFSETS_MS.length - 1] ?? 0
  const seasonStartMs =
    GW_SEASON_ANCHOR_START_MS +
    (season - GW_SEASON_ANCHOR_SEASON) * GW_SEASON_CADENCE_MS
  return (
    nowMs >= seasonStartMs + lastSlotOffset + FINAL_WAR_DURATION_AND_BUFFER_MS
  )
}

function asBoundedInt(
  value: unknown,
  low: number,
  high: number,
  allowString = false
): number | null {
  if (typeof value === 'number') {
    return Number.isInteger(value) && value >= low && value <= high
      ? value
      : null
  }
  if (allowString && typeof value === 'string' && /^\d+$/.test(value.trim())) {
    const parsed = Number.parseInt(value.trim(), 10)
    return Number.isInteger(parsed) && parsed >= low && parsed <= high
      ? parsed
      : null
  }
  return null
}

function asCatalogId(value: unknown): string | null {
  if (typeof value !== 'string') return null
  const trimmed = value.trim()
  return CATALOG_ID_RE.test(trimmed) ? trimmed : null
}

function sanitizeUnits(raw: unknown): z.infer<typeof heroUnitSchema>[] {
  if (!Array.isArray(raw)) return []
  const units: z.infer<typeof heroUnitSchema>[] = []
  for (const entry of raw) {
    if (!entry || typeof entry !== 'object') continue
    const unit = entry as Record<string, unknown>
    const id = asCatalogId(unit.unitId)
    if (!id) continue
    units.push({
      id,
      rank: asBoundedInt(unit.rank, 0, 255),
      xpLevel: asBoundedInt(unit.xpLevel, 0, 255),
      starLevel: asBoundedInt(unit.starLevel, 0, 255),
      progressionIndex: asBoundedInt(unit.progressionIndex, 0, 255),
      activeAbilityLevel: asBoundedInt(unit.activeAbilityLevel, 0, 255),
      passiveAbilityLevel: asBoundedInt(unit.passiveAbilityLevel, 0, 255),
      startHpBefore: asBoundedInt(unit.startHPBefore, 0, 100_000_000),
      remainingHpBefore: asBoundedInt(unit.remainingHPBefore, 0, 100_000_000),
      startHpAfter: asBoundedInt(unit.startHPAfter, 0, 100_000_000),
      remainingHpAfter: asBoundedInt(unit.remainingHPAfter, 0, 100_000_000)
    })
  }
  return units.sort((a, b) => a.id.localeCompare(b.id)).slice(0, 5)
}

function sanitizeBuffs(raw: unknown): z.infer<typeof buffSchema>[] {
  if (!Array.isArray(raw)) return []
  const buffs: z.infer<typeof buffSchema>[] = []
  for (const entry of raw) {
    if (!entry || typeof entry !== 'object') continue
    const buff = entry as Record<string, unknown>
    const scope = asCatalogId(buff.scope)
    const abilityId = asCatalogId(buff.abilityId)
    if (!scope || !abilityId) continue
    buffs.push({ scope, abilityId })
    if (buffs.length >= 32) break
  }
  return buffs
}

/** Matches `public.war_zone_captured(attempt_result, defender_units_json)`. */
export function deriveWarOutcome(
  attemptResult: unknown,
  defenderUnitsRaw: unknown
): 'capture' | 'no_capture' | 'unknown' {
  if (attemptResult === 'loss') return 'no_capture'
  if (attemptResult !== 'win') return 'unknown'
  if (Array.isArray(defenderUnitsRaw) && defenderUnitsRaw.length > 0) {
    const anyDefenderSurvived = defenderUnitsRaw.some((entry) => {
      if (!entry || typeof entry !== 'object') return false
      const hp = (entry as Record<string, unknown>).remainingHPAfter
      if (typeof hp === 'number') return Number.isFinite(hp) && hp > 0
      if (typeof hp === 'string' && hp.trim() !== '') {
        const parsed = Number(hp)
        return Number.isFinite(parsed) && parsed > 0
      }
      return false
    })
    if (anyDefenderSurvived) return 'no_capture'
  }
  return 'capture'
}

let cachedIndex:
  { expiresAt: number; value: Map<number, SeasonIndexEntry> } | undefined
const cachedConflicts = new Map<
  number,
  { expiresAt: number; value: Set<string> }
>()

export function resetPartnerWarExportCache(): void {
  cachedIndex = undefined
  cachedConflicts.clear()
}

async function fetchAllCompletedMatches(
  client: PartnerQueryClient
): Promise<RawMatchRow[]> {
  const rows: RawMatchRow[] = []
  for (let offset = 0; ; offset += MATCH_PAGE_SIZE) {
    const { data, error } = await client
      .from<RawMatchRow>('guild_war_matches')
      .select(MATCH_SELECT)
      .eq('war_status', 'completed')
      .not('war_season', 'is', null)
      .gt('war_season', 0)
      .order('war_season', { ascending: false })
      .order('war_id', { ascending: true })
      .order('guild_code', { ascending: true })
      .range(offset, offset + MATCH_PAGE_SIZE - 1)
    if (error) {
      if (error.code === 'PGRST103') break
      throw new Error(`Failed to load completed war matches: ${error.message}`)
    }
    const page = data ?? []
    rows.push(...page)
    if (page.length < MATCH_PAGE_SIZE) break
  }
  return rows
}

async function fetchActiveSeasons(
  client: PartnerQueryClient
): Promise<Set<number>> {
  const cutoff = new Date(
    Date.now() - ACTIVE_WAR_LOOKBACK_DAYS * 24 * 60 * 60 * 1000
  ).toISOString()
  const { data, error } = await client
    .from<ActiveMatchRow>('guild_war_matches')
    .select('war_season')
    .eq('war_status', 'active')
    .not('war_season', 'is', null)
    .gt('war_season', 0)
    .gte('war_start_date', cutoff)
  if (error) {
    throw new Error(`Failed to check active war seasons: ${error.message}`)
  }
  const active = new Set<number>()
  for (const row of data ?? []) {
    if (typeof row.war_season === 'number' && row.war_season > 0) {
      active.add(row.war_season)
    }
  }
  return active
}

async function countMatchBattles(
  client: PartnerQueryClient,
  matchId: string
): Promise<number> {
  const { count, error } = await client
    .from<{ id: string }>('guild_war_battles')
    .select('id, guild_war_matches!inner(id)', { count: 'exact', head: true })
    .eq('guild_war_matches.id', matchId)
  if (error) {
    throw new Error(`Failed to count match battles: ${error.message}`)
  }
  return count ?? 0
}

async function countSeasonAttempts(
  client: PartnerQueryClient,
  season: number,
  duplicateMatchIds: string[],
  battlefieldLevel?: number
): Promise<number> {
  let query = client
    .from<{ id: string }>('guild_war_battles')
    .select('id, guild_war_matches!inner(id)', { count: 'exact', head: true })
    .eq('guild_war_matches.war_status', 'completed')
    .eq('guild_war_matches.war_season', season)

  if (duplicateMatchIds.length > 0) {
    query = query.not(
      'guild_war_matches.id',
      'in',
      `(${duplicateMatchIds.join(',')})`
    )
  }
  if (battlefieldLevel !== undefined) {
    query = query.eq('guild_war_matches.battlefield_level', battlefieldLevel)
  }

  const { count, error } = await query
  if (error) {
    throw new Error(
      `Failed to count war attempts for season ${season}: ${error.message}`
    )
  }
  return count ?? 0
}

async function pickCanonicalMatch(
  client: PartnerQueryClient,
  mirrors: RawMatchRow[]
): Promise<{ canonical: RawMatchRow; duplicates: string[] }> {
  const sorted = [...mirrors].sort((a, b) =>
    a.guild_code.localeCompare(b.guild_code)
  )
  if (sorted.length === 1) {
    return { canonical: sorted[0]!, duplicates: [] }
  }
  const counts = await Promise.all(
    sorted.map((match) => countMatchBattles(client, match.id))
  )
  let bestIdx = 0
  let bestCount = counts[0] ?? 0
  for (let i = 1; i < sorted.length; i++) {
    const candidateCount = counts[i] ?? 0
    if (candidateCount > bestCount) {
      bestCount = candidateCount
      bestIdx = i
    }
  }
  const canonical = sorted[bestIdx]!
  const duplicates = sorted.filter((_, idx) => idx !== bestIdx).map((m) => m.id)
  return { canonical, duplicates }
}

async function loadCompletedSeasonsIndex(
  supabase: ReturnType<typeof serviceDb>
): Promise<Map<number, SeasonIndexEntry>> {
  const now = Date.now()
  if (cachedIndex && cachedIndex.expiresAt > now) return cachedIndex.value

  const client = asQueryClient(supabase)
  const [completedMatches, activeSeasons] = await Promise.all([
    fetchAllCompletedMatches(client),
    fetchActiveSeasons(client)
  ])

  const bySeasonAndWar = new Map<number, Map<string, RawMatchRow[]>>()
  for (const match of completedMatches) {
    const season = asBoundedInt(match.war_season, 1, 1000)
    if (
      season === null ||
      activeSeasons.has(season) ||
      !isGwSeasonCompleted(season, now)
    ) {
      continue
    }
    let wars = bySeasonAndWar.get(season)
    if (!wars) {
      wars = new Map<string, RawMatchRow[]>()
      bySeasonAndWar.set(season, wars)
    }
    const list = wars.get(match.war_id)
    if (list) list.push(match)
    else wars.set(match.war_id, [match])
  }

  const seasons = [...bySeasonAndWar.keys()].sort((a, b) => b - a)
  const entries = await Promise.all(
    seasons.map(async (season) => {
      const wars = bySeasonAndWar.get(season)!
      const resolved = await Promise.all(
        [...wars.values()].map((mirrors) => pickCanonicalMatch(client, mirrors))
      )
      const duplicateMatchIds: string[] = []
      const canonicalWarIds: string[] = []
      const matchRoundById = new Map<string, number | null>()
      const battlefieldLevels = new Set<number>()

      for (const { canonical, duplicates } of resolved) {
        canonicalWarIds.push(canonical.war_id)
        duplicateMatchIds.push(...duplicates)
        matchRoundById.set(
          canonical.id,
          asBoundedInt(canonical.war_number, 1, 6, true)
        )
        const level = asBoundedInt(canonical.battlefield_level, 1, 5)
        if (level !== null) battlefieldLevels.add(level)
      }

      const totalAttempts = await countSeasonAttempts(
        client,
        season,
        duplicateMatchIds
      )
      if (totalAttempts <= 0) return null

      return [
        season,
        {
          summary: {
            season,
            schemaVersion: PARTNER_WAR_ATTEMPTS_SCHEMA_VERSION,
            wars: canonicalWarIds.length,
            totalAttempts,
            battlefieldLevels: [...battlefieldLevels].sort((a, b) => a - b)
          },
          canonicalWarIds,
          duplicateMatchIds,
          matchRoundById
        }
      ] as const
    })
  )

  const index = new Map<number, SeasonIndexEntry>()
  for (const item of entries) {
    if (item) index.set(item[0], item[1])
  }

  cachedIndex = { expiresAt: Date.now() + CACHE_TTL_MS, value: index }
  return index
}

async function loadSeasonConflictedZones(
  client: PartnerQueryClient,
  season: number,
  warIds: string[]
): Promise<Set<string>> {
  const now = Date.now()
  const existing = cachedConflicts.get(season)
  if (existing && existing.expiresAt > now) return existing.value

  const chunks: string[][] = []
  for (let i = 0; i < warIds.length; i += CONFLICT_WAR_CHUNK_SIZE) {
    chunks.push(warIds.slice(i, i + CONFLICT_WAR_CHUNK_SIZE))
  }

  const conflicted = new Set<string>()
  let tableUnavailable = false

  await Promise.all(
    chunks.map(async (chunk) => {
      for (let offset = 0; ; offset += CONFLICT_PAGE_SIZE) {
        if (tableUnavailable) break
        const { data, error } = await client
          .from<RawConflictRow>('guild_war_layout_conflicts')
          .select('zone_row_id')
          .in('war_id', chunk)
          .range(offset, offset + CONFLICT_PAGE_SIZE - 1)
        if (error) {
          if (error.code === 'PGRST103') break
          if (isMissingRelationError(error)) {
            tableUnavailable = true
            break
          }
          throw new Error(
            `Failed to load layout conflicts for season ${season}: ${error.message}`
          )
        }
        const rows = data ?? []
        for (const row of rows) {
          if (row.zone_row_id) conflicted.add(row.zone_row_id)
        }
        if (rows.length < CONFLICT_PAGE_SIZE) break
      }
    })
  )

  cachedConflicts.set(season, {
    expiresAt: Date.now() + CACHE_TTL_MS,
    value: conflicted
  })
  return conflicted
}

export async function listPartnerWarExports(
  supabase: ReturnType<typeof serviceDb>
): Promise<PartnerWarSeasonSummary[]> {
  const index = await loadCompletedSeasonsIndex(supabase)
  return [...index.values()].map((entry) => entry.summary)
}

export async function loadPartnerWarAttempts(
  supabase: ReturnType<typeof serviceDb>,
  params: {
    season: number
    offset: number
    limit: number
    battlefieldLevel?: number
  }
): Promise<PartnerWarAttemptsPage | null> {
  const index = await loadCompletedSeasonsIndex(supabase)
  const seasonEntry = index.get(params.season)
  if (!seasonEntry) return null

  if (
    params.battlefieldLevel === undefined &&
    params.offset >= seasonEntry.summary.totalAttempts
  ) {
    return {
      schemaVersion: PARTNER_WAR_ATTEMPTS_SCHEMA_VERSION,
      season: params.season,
      totalAttempts: seasonEntry.summary.totalAttempts,
      offset: params.offset,
      limit: params.limit,
      nextOffset: null,
      attempts: []
    }
  }

  const client = asQueryClient(supabase)
  let query = client
    .from<RawBattleRow>('guild_war_battles')
    .select(BATTLE_SELECT, { count: 'exact' })
    .eq('guild_war_matches.war_status', 'completed')
    .eq('guild_war_matches.war_season', params.season)

  if (seasonEntry.duplicateMatchIds.length > 0) {
    query = query.not(
      'guild_war_matches.id',
      'in',
      `(${seasonEntry.duplicateMatchIds.join(',')})`
    )
  }
  if (params.battlefieldLevel !== undefined) {
    query = query.eq(
      'guild_war_matches.battlefield_level',
      params.battlefieldLevel
    )
  }

  const { data, count, error } = await query
    .order('id', { ascending: true })
    .range(params.offset, params.offset + params.limit - 1)

  if (error) {
    if (error.code === 'PGRST103') {
      const totalAttempts =
        count ??
        (await countSeasonAttempts(
          client,
          params.season,
          seasonEntry.duplicateMatchIds,
          params.battlefieldLevel
        ))
      return {
        schemaVersion: PARTNER_WAR_ATTEMPTS_SCHEMA_VERSION,
        season: params.season,
        totalAttempts,
        offset: params.offset,
        limit: params.limit,
        nextOffset: null,
        attempts: []
      }
    }
    throw new Error(
      `Failed to load war attempts for season ${params.season}: ${error.message}`
    )
  }

  const rows = data ?? []
  const needsConflictCheck = rows.some(
    (row) => firstRelation(row.guild_war_zones)?.board_id != null
  )
  const conflictedZones = needsConflictCheck
    ? await loadSeasonConflictedZones(
        client,
        params.season,
        seasonEntry.canonicalWarIds
      )
    : new Set<string>()

  const attempts = rows.map((row) => {
    const match = firstRelation(row.guild_war_matches)
    const zone = firstRelation(row.guild_war_zones)
    const rawBoardId = asCatalogId(zone?.board_id)
    const board =
      rawBoardId && (!row.zone_id || !conflictedZones.has(row.zone_id))
        ? { id: rawBoardId, evidence: 'retained_zone_board' as const }
        : { id: null, evidence: 'unknown' as const }

    return partnerWarAttemptSchema.parse({
      warRound: match
        ? (seasonEntry.matchRoundById.get(match.id) ?? null)
        : null,
      battlefieldLevel: asBoundedInt(match?.battlefield_level, 1, 5),
      zoneType: asCatalogId(row.zone_type),
      board,
      attacker: sanitizeUnits(row.attacker_units_json),
      defender: sanitizeUnits(row.defender_units_json),
      attackerMachine: asCatalogId(row.attacker_mow),
      defenderMachine: asCatalogId(row.defender_mow),
      attempt: asBoundedInt(row.attempt_number, 1, 10_000),
      attemptDebuff: asBoundedInt(row.attempt_debuff, 0, 1000),
      buffs: sanitizeBuffs(row.buffs),
      outcome: deriveWarOutcome(row.attempt_result, row.defender_units_json),
      score: asBoundedInt(row.score_earned, 0, 1_000_000)
    })
  })

  const totalAttempts = count ?? seasonEntry.summary.totalAttempts
  const nextOffset =
    attempts.length > 0 && params.offset + attempts.length < totalAttempts
      ? params.offset + attempts.length
      : null

  return {
    schemaVersion: PARTNER_WAR_ATTEMPTS_SCHEMA_VERSION,
    season: params.season,
    totalAttempts,
    offset: params.offset,
    limit: params.limit,
    nextOffset,
    attempts
  }
}

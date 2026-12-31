import type {
  Database,
  Json,
  TypedSupabaseClient
} from '@tacticus/app-core/types'
import { completeRows } from '../analytics/complete-rows.ts'
import { isWarZoneCaptured } from './war-zone-captured.ts'
import { teamSize, unitKeyPattern } from './team-keys.ts'
import type { TeamAnalysis, TeamRequest } from './team-analysis'
import { initNodeSolver } from '../boss-assignments/init-node-solver.ts'
import { plannerBatch } from '../../../packages/solver-core/src/wasmLoader.ts'

export type Attack = Pick<
  Database['public']['Tables']['guild_war_battles']['Row'],
  | 'id'
  | 'attacker_units_json'
  | 'defender_units_json'
  | 'attempt_result'
  | 'attempt_debuff'
  | 'zone_type'
  | 'score_earned'
>

function unitKey(unit: Json) {
  if (!unit || typeof unit !== 'object' || Array.isArray(unit)) return null
  const key = unit.heroKey ?? unit.unitId ?? unit.id
  return typeof key === 'string' ? key : null
}

function lineup(units: Json) {
  if (!Array.isArray(units) || !units.length || units.length > teamSize)
    return null
  const keys: string[] = []
  for (const unit of units) {
    const key = unitKey(unit)
    if (!key || !unitKeyPattern.test(key)) return null
    keys.push(key)
  }
  return keys.sort().join(',')
}

type RecordCount = { uses: number; wins: number }
function percentage({ wins, uses }: RecordCount) {
  return uses ? Math.round((1000 * wins) / uses) / 10 : 0
}
function groups<T extends string | number | null>() {
  const samples = new Map<T, RecordCount>()
  return {
    count(key: T, wins: number, uses = 1) {
      const tally = samples.get(key) ?? { uses: 0, wins: 0 }
      tally.uses += uses
      tally.wins += wins
      samples.set(key, tally)
    },
    results() {
      return Array.from(samples, ([value, record]) => ({
        value,
        uses: record.uses,
        winRate: percentage(record)
      })).sort(
        (a, b) =>
          b.uses - a.uses || String(a.value).localeCompare(String(b.value))
      )
    }
  }
}

function breakdowns() {
  const zones = groups<string | null>()
  const debuffs = groups<number | null>()
  const defenders = groups<string>()
  return { zones, debuffs, defenders }
}

export function summarizeTeam(
  heroKeys: string[],
  attacks: Attack[]
): TeamAnalysis {
  const expected = [...heroKeys].sort().join(',')
  const seen = new Set<string>()
  const counts = breakdowns()
  let wins = 0,
    losses = 0,
    score = 0,
    scored = 0
  for (const row of attacks) {
    if (seen.has(row.id) || lineup(row.attacker_units_json) !== expected)
      continue
    seen.add(row.id)
    // An attack without a recorded result counts as a use, never as a win.
    const known = row.attempt_result === 'win' || row.attempt_result === 'loss'
    const win =
      known && isWarZoneCaptured(row.attempt_result, row.defender_units_json)
    if (win) wins++
    else if (known) losses++
    if (row.score_earned != null) {
      scored++
      score += row.score_earned
    }
    counts.zones.count(row.zone_type, Number(win))
    counts.debuffs.count(row.attempt_debuff, Number(win))
    const defense = lineup(row.defender_units_json)
    if (defense) counts.defenders.count(defense, Number(win))
  }
  return report(counts, seen.size, wins, losses, score, scored)
}

function report(
  { zones, debuffs, defenders }: ReturnType<typeof breakdowns>,
  totalUsed: number,
  wins: number,
  losses: number,
  score: number,
  scored: number
): TeamAnalysis {
  return {
    totalUsed,
    wins,
    losses,
    winRate: percentage({ wins, uses: totalUsed }),
    avgScore: scored
      ? Math.round((10 * score) / scored) / 10
      : totalUsed
        ? null
        : 0,
    zoneBreakdown: zones
      .results()
      .map(({ value, ...entry }) => ({ zoneType: value, ...entry })),
    debuffBreakdown: debuffs
      .results()
      .sort((a, b) => (a.value ?? Infinity) - (b.value ?? Infinity))
      .map(({ value, ...entry }) => ({
        debuffLevel: value == null ? null : String(value),
        ...entry
      })),
    matchups: defenders
      .results()
      .map(({ value, ...entry }) => ({ defenderTeam: value, ...entry }))
  }
}

type Batch = (rows: Float64Array) => Float64Array

function index<T>(map: Map<T, number>, key: T) {
  const prior = map.get(key)
  if (prior !== undefined) return prior
  const next = map.size
  map.set(key, next)
  return next
}

// Pack only candidates whose five keys belong to the requested set. Rust
// checks distinct slots before consuming a battle ID, across all query pages.
export function batchTeam(heroKeys: string[], attacks: Attack[], batch: Batch) {
  const ids = new Map<string, number>()
  const zones = new Map<string | null, number>()
  const debuffs = new Map<number | null, number>()
  const defenders = new Map<string, number>()
  const candidates: Attack[] = []
  const stride = 12
  const input = new Float64Array(attacks.length * stride)
  attacksLoop: for (const row of attacks) {
    const units = row.attacker_units_json
    if (!Array.isArray(units) || units.length !== teamSize) continue
    let slots = 0
    for (const unit of units) {
      const key = unitKey(unit)
      const slot = key ? heroKeys.indexOf(key) : -1
      if (slot < 0) continue attacksLoop
      slots = (slots << 3) | slot
    }
    const offset = candidates.length * stride
    candidates.push(row)
    input[offset] = slots
    input[offset + 1] = index(ids, row.id)
    input[offset + 2] =
      row.attempt_result === 'win' ? 1 : row.attempt_result === 'loss' ? 2 : 0
    const defense = row.defender_units_json
    input[offset + 3] = Number(
      row.attempt_result === 'win' && !isWarZoneCaptured('win', defense)
    )
    input[offset + 4] = row.score_earned ?? NaN
    input[offset + 5] = index(zones, row.zone_type)
    input[offset + 6] = index(debuffs, row.attempt_debuff)
    if (Array.isArray(defense) && defense.length <= teamSize) {
      let pos = offset + 7
      for (const unit of defense) {
        const key = unitKey(unit)
        if (!key || !unitKeyPattern.test(key)) {
          input[offset + 7] = 0
          break
        }
        input[pos++] = 1 + index(defenders, key)
      }
    }
  }
  const output = batch(input.subarray(0, candidates.length * stride))
  if (!(output instanceof Float64Array)) throw new Error('Invalid team summary')
  let cursor = 0
  function count(max: number) {
    const n = output[cursor++]
    if (n == null || !Number.isInteger(n) || n < 0 || n > max)
      throw new Error('Invalid team count')
    return n
  }
  const uses = count(ids.size)
  const wins = count(uses)
  const losses = count(uses - wins)
  const score = output[cursor++]
  if (score == null || !Number.isFinite(score))
    throw new Error('Invalid team score')
  const scored = count(uses)
  const counts = breakdowns()
  function read(
    add: (row: Attack, wins: number, uses: number) => void,
    optional = false
  ) {
    let remaining = uses
    let remainingWins = wins
    for (let n = count(uses); n > 0; n--) {
      const row = candidates[count(candidates.length - 1)]
      const size = count(remaining)
      const won = count(Math.min(size, remainingWins))
      if (!row || !size) throw new Error('Invalid team group')
      add(row, won, size)
      remaining -= size
      remainingWins -= won
    }
    if (!optional && (remaining || remainingWins))
      throw new Error('Incomplete team groups')
  }
  read((row, w, u) => counts.zones.count(row.zone_type, w, u))
  read((row, w, u) => counts.debuffs.count(row.attempt_debuff, w, u))
  read((row, w, u) => {
    const key = lineup(row.defender_units_json)
    if (!key) throw new Error('Invalid defense')
    counts.defenders.count(key, w, u)
  }, true)
  if (cursor !== output.length) throw new Error('Unexpected team data')
  return report(counts, uses, wins, losses, score, scored)
}

export async function analyzeAttacks(heroKeys: string[], attacks: Attack[]) {
  // Keep one deduplication scope across slices and bound the WASM allocation.
  if (attacks.length >= 512 && attacks.length <= 100_000) {
    try {
      const batch = (await initNodeSolver()) ? plannerBatch('war_team') : null
      if (batch) return batchTeam(heroKeys, attacks, batch)
    } catch {
      // During solver rollout, rebuild the entire report from the same rows.
    }
  }
  return summarizeTeam(heroKeys, attacks)
}

/** Keep the guild season window identical to individual hero results. */
export async function readTeamAnalysis(
  db: TypedSupabaseClient,
  guild: string,
  { heroKeys, seasonCount }: TeamRequest
) {
  const wars = await completeRows(
    (from, to) =>
      db
        .from('guild_war_matches')
        .select('war_id, war_season', { count: 'exact' })
        .eq('guild_code', guild)
        .order('war_id')
        .range(from, to),
    (r) => r.war_id
  )
  const latest = wars.reduce(
    (max, row) => Math.max(max, row.war_season ?? 0),
    0
  )
  const ids = wars
    .filter((w) => w.war_season != null && w.war_season > latest - seasonCount)
    .map((w) => w.war_id)

  const attacks: Attack[] = []
  // Use the JSON containment index on one attacker. Older imports can mix key formats
  // in the same lineup, so compare the complete, unordered five after this lookup.
  for (let offset = 0; offset < ids.length; offset += 60) {
    const matches = ids.slice(offset, offset + 60)
    const pages = await Promise.all(
      ['unitId', 'heroKey', 'id'].map((field) =>
        completeRows(
          (from, to) =>
            db
              .from('guild_war_battles')
              .select(
                'id, attacker_units_json, defender_units_json, attempt_result, attempt_debuff, zone_type, score_earned',
                { count: 'exact' }
              )
              .eq('guild_code', guild)
              .eq('is_guild_member', true)
              .in('war_id', matches)
              .contains(
                'attacker_units_json',
                JSON.stringify([{ [field]: heroKeys[0] }])
              )
              .order('id')
              .range(from, to),
          (r) => r.id
        )
      )
    )
    for (const page of pages) attacks.push(...page)
  }
  return analyzeAttacks(heroKeys, attacks)
}

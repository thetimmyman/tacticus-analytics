import type {
  Database,
  Json,
  TypedSupabaseClient
} from '@tacticus/app-core/types'
import { completeRows } from '@/app/lib/analytics/complete-rows'
import { isWarZoneCaptured } from './war-zone-captured'
import {
  unitKeyPattern,
  teamSize,
  type TeamAnalysis,
  type TeamRequest
} from './team-analysis'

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

function lineup(units: Json) {
  if (!Array.isArray(units) || !units.length || units.length > teamSize)
    return null
  const keys: string[] = []
  for (const unit of units) {
    if (!unit || typeof unit !== 'object' || Array.isArray(unit)) return null
    const key = unit.heroKey ?? unit.unitId ?? unit.id
    if (typeof key !== 'string' || !unitKeyPattern.test(key)) return null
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
    count(key: T, win: boolean) {
      const tally = samples.get(key) ?? { uses: 0, wins: 0 }
      tally.uses++
      if (win) tally.wins++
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

export function summarizeTeam(
  heroKeys: string[],
  attacks: Attack[]
): TeamAnalysis {
  const expected = [...heroKeys].sort().join(',')
  const seen = new Set<string>()
  const zones = groups<string | null>()
  const debuffs = groups<number | null>()
  const defenders = groups<string>()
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
    zones.count(row.zone_type, win)
    debuffs.count(row.attempt_debuff, win)
    const defense = lineup(row.defender_units_json)
    if (defense) defenders.count(defense, win)
  }
  const totalUsed = seen.size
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
  return summarizeTeam(heroKeys, attacks)
}

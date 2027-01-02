import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '@tacticus/app-core/types'
import { getSeasonLineup } from '@/app/lib/loki/season-configs'
import {
  comparableSeasons,
  rankLineups,
  fightKey,
  type EvidenceRow,
  type FightComparison
} from './lineup-evidence'

/** First season with a captured lineup, so the first with known maps. */
const OLDEST_SEASON = 99
/** The API never returns more rows than this in one answer. */
const PAGE_ROWS = 10_000

const COLUMNS =
  'team_hash, team_composition, meta_team, season, attack_count, damage_avg, damage_p90, runs, kills, weak_runs, players, guilds, run_p10, run_p25, run_median, run_mean, power_median, reference_power, power_slope, typical_damage, typical_low, typical_high, boss_type, sub_boss_name, encounter_index, rarity_set'

type FightRow = EvidenceRow & {
  boss_type: string
  sub_boss_name: string | null
  encounter_index: number | null
  rarity_set: string | null
}

export interface Fight extends FightComparison {
  boss_type: string
  rarity_set: string
  encounter_index: number
  sub_boss_name: string | null
  /** Board id such as GB_Magnus_04; null when the season's map is not known. */
  map: string | null
}

/**
 * Every fight of these bosses in one season, each with its ranked lineups.
 * Seasons with the same stage and map are added; other seasons never are.
 */
export async function loadFights(
  supabase: SupabaseClient<Database>,
  season: string,
  bossTypes: string[]
): Promise<Map<string, Fight>> {
  const comparable = comparableSeasons(
    Number(season),
    getSeasonLineup,
    OLDEST_SEASON
  )
  const bosses = new Map([[season, new Set(bossTypes)]])
  for (const [key, { seasons }] of comparable) {
    const boss = key.split('|')[0]!
    if (!bossTypes.includes(boss)) continue
    for (const earlier of seasons)
      bosses.set(earlier, (bosses.get(earlier) ?? new Set()).add(boss))
  }

  const wanted = [...bosses]
    .map(
      ([each, names]) =>
        `and(season.eq.${quote(each)},boss_type.in.(${[...names].map(quote).join(',')}))`
    )
    .join(',')
  const rows: FightRow[] = []
  for (;;) {
    const { data, error } = await supabase
      .from('meta_atlas_data')
      .select(COLUMNS)
      .or(wanted)
      .not('rarity_set', 'is', null)
      // A unique order, so no row is read twice or missed between pages.
      .order('season', { ascending: false })
      .order('boss_type')
      .order('rarity_set')
      .order('encounter_index')
      .order('team_hash')
      .range(rows.length, rows.length + PAGE_ROWS - 1)
    if (error) throw error
    rows.push(...((data ?? []) as unknown as FightRow[]))
    if ((data?.length ?? 0) < PAGE_ROWS) break
  }

  const grouped = new Map<string, FightRow[]>()
  for (const row of rows) {
    const key = fightKey(row.boss_type, row.rarity_set, row.encounter_index)
    const allowed = comparable.get(key)?.seasons ?? [season]
    if (!allowed.includes(row.season) || !bossTypes.includes(row.boss_type))
      continue
    const group = grouped.get(key)
    if (group) group.push(row)
    else grouped.set(key, [row])
  }

  const fights = new Map<string, Fight>()
  for (const [key, group] of grouped) {
    const first = group[0]!
    fights.set(key, {
      ...rankLineups(group),
      boss_type: first.boss_type,
      rarity_set: first.rarity_set!,
      encounter_index: first.encounter_index ?? 0,
      sub_boss_name: first.sub_boss_name,
      map: comparable.get(key)?.map ?? null
    })
  }
  return fights
}

const quote = (value: string) => `"${value.replace(/["\\]/g, '\\$&')}"`

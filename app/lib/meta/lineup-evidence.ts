/**
 * Ranks the lineups recorded for one fight: same boss, stage, encounter and map.
 *
 * Every figure comes from real battles; nothing here is simulated. Each season
 * already stores what a typical player does at that fight's usual hero power
 * (`typical_damage`). Up to five seasons with the same fight count equally, so a
 * busy season does not drown out the others.
 */

/** Fewer players than this cannot be ranked, and their number stays private. */
export const MIN_PLAYERS = 10
export const MAX_SEASONS = 5
/** Lineups sharing this many heroes or fewer count as a different team. */
const DIFFERENT_TEAM_HEROES = 2
/** Seasons are only added together when they share this many ranked lineups. */
const MIN_SHARED_LINEUPS = 3
const Z95 = 1.96

export interface EvidenceRow {
  team_hash: string
  team_composition: string | null
  meta_team: string | null
  season: string
  attack_count: number | null
  damage_avg: number | null
  damage_p90: number | null
  runs: number | null
  kills: number | null
  weak_runs: number | null
  players: number | null
  guilds: number | null
  run_p10: number | null
  run_p25: number | null
  run_median: number | null
  run_mean: number | null
  power_median: number | null
  reference_power: number | null
  power_slope: number | null
  typical_damage: number | null
  typical_low: number | null
  typical_high: number | null
}

/**
 * best: first in the ranking. even: the data cannot tell it from the best.
 * behind: clearly lower. few: too few players to rank.
 */
export type LineupStanding = 'best' | 'even' | 'behind' | 'few'

export interface LineupEvidence {
  standing: LineupStanding
  /** Damage of a typical player at the fight's usual hero power; null if unranked. */
  typical: number | null
  low: number | null
  high: number | null
  /** Share of the best lineup's typical damage. */
  share: number | null
  /** Battles and kills over all seasons used. */
  runs: number
  kills: number
  weak_runs: number
  /** From the season with the most players; null under ten. */
  players: number | null
  guilds: number | null
  /** As recorded in the newest season used. p10 is null under ten players. */
  recorded: {
    season: string
    p10: number | null
    median: number | null
    mean: number | null
    p90: number | null
  }
  /** Newest first. */
  seasons: string[]
  /** Its seasons disagree by more than chance. */
  changed: boolean
}

export interface RankedLineup {
  team_hash: string
  team_composition: string
  meta_team: string | null
  evidence: LineupEvidence
  /** For upgrade plans: cautious where few players used the lineup. */
  planning_damage: number
}

export interface LineupSwap {
  team_hash: string
  out: string
  in: string
  /** Change in typical damage against the best lineup, such as -0.08. */
  change: number
  /** False when the data cannot tell the two lineups apart. */
  clear: boolean
}

export interface FightComparison {
  lineups: RankedLineup[]
  /** Seasons used, newest first. */
  seasons: string[]
  ranked_count: number
  /** Lineups the data cannot tell from the best one. */
  even_count: number
  /** Hero power the typical damage is given for. */
  reference_power: number | null
  /** The best lineup that is not a variation of the first one. */
  alternative: string | null
  /** One-unit changes to the best lineup, best first. */
  swaps: LineupSwap[]
}

interface Estimate {
  season: string
  log: number
  /** Error below and above; few players often make these very unequal. */
  down: number
  up: number
}

const median = (values: number[]): number => {
  const sorted = [...values].sort((a, b) => a - b)
  const half = sorted.length >> 1
  return sorted.length % 2
    ? sorted[half]!
    : (sorted[half - 1]! + sorted[half]!) / 2
}
const mean = (values: number[]) =>
  values.reduce((sum, value) => sum + value, 0) / values.length
const newestFirst = (a: string, b: string) => Number(b) - Number(a)

/** Heroes, then the machine of war, as written in a stored composition. */
export function lineupUnits(composition: string | null): {
  heroes: string[]
  mow: string | null
} {
  const [heroes = '', mow = ''] = (composition ?? '').split(' + ')
  return {
    heroes: heroes
      .split(',')
      .map((name) => name.trim())
      .filter(Boolean),
    mow: mow.trim() || null
  }
}

function seasonEstimate(row: EvidenceRow): Estimate | null {
  const { typical_damage: mid, typical_low: low, typical_high: high } = row
  if ((row.players ?? 0) < MIN_PLAYERS || !mid || !high || low === null)
    return null
  return {
    season: row.season,
    log: Math.log(mid),
    down: Math.max(0, Math.log(mid / Math.max(low, 1)) / Z95),
    up: Math.max(0, Math.log(high / mid) / Z95)
  }
}

/**
 * Brings seasons to one hero power and general level. A patch or stronger
 * equipment lifts every lineup, so seasons are linked by the lineups they
 * share. A season without enough of those is left out: its level is unknown.
 */
function levelSeasons(rows: EvidenceRow[]): {
  estimates: Map<string, Estimate[]>
  anchor: string | null
} {
  const bySeason = new Map<string, Map<string, Estimate>>()
  for (const row of rows) {
    const estimate = seasonEstimate(row)
    if (!estimate) continue
    const season = bySeason.get(row.season) ?? new Map<string, Estimate>()
    bySeason.set(row.season, season.set(row.team_hash, estimate))
  }
  const left = [...bySeason.keys()].sort(newestFirst)
  const shared = (a: string, b: string) =>
    [...bySeason.get(a)!.keys()].filter((team) => bySeason.get(b)!.has(team))
      .length
  // A season that has only just begun must not displace the earlier ones.
  const anchor =
    left.find((a) =>
      left.some((b) => b !== a && shared(a, b) >= MIN_SHARED_LINEUPS)
    ) ??
    [...left].sort((a, b) => bySeason.get(b)!.size - bySeason.get(a)!.size)[0]
  const estimates = new Map<string, Estimate[]>()
  if (!anchor) return { estimates, anchor: null }

  const reference = (season: string) =>
    rows.find((row) => row.season === season && row.reference_power)
      ?.reference_power
  const power = reference(anchor)
  for (const row of rows) {
    const estimate = bySeason.get(row.season)?.get(row.team_hash)
    if (estimate && power && row.reference_power)
      estimate.log +=
        (row.power_slope ?? 1) * Math.log(power / row.reference_power)
  }
  const add = (season: string, shift: number) => {
    left.splice(left.indexOf(season), 1)
    for (const [team, entry] of bySeason.get(season)!)
      estimates.set(team, [
        ...(estimates.get(team) ?? []),
        { ...entry, log: entry.log - shift }
      ])
  }
  add(anchor, 0)
  for (;;) {
    let linked = false
    for (const season of [...left]) {
      const gaps = [...bySeason.get(season)!].flatMap(([team, entry]) => {
        const known = estimates.get(team)
        return known ? [entry.log - mean(known.map((each) => each.log))] : []
      })
      if (gaps.length < MIN_SHARED_LINEUPS) continue
      add(season, median(gaps))
      linked = true
    }
    if (!linked) return { estimates, anchor }
  }
}

/** Equal weight per season; seasons that disagree widen the margin. */
function combine(estimates: Estimate[]): Omit<Estimate, 'season'> {
  const log = mean(estimates.map((entry) => entry.log))
  const n = estimates.length
  const within = (side: 'down' | 'up') =>
    estimates.reduce((sum, entry) => sum + entry[side] ** 2, 0) / n ** 2
  const between =
    n === 1
      ? 0
      : estimates.reduce((sum, entry) => sum + (entry.log - log) ** 2, 0) /
        (n * (n - 1))
  return {
    log,
    down: Math.sqrt(Math.max(within('down'), between)),
    up: Math.sqrt(Math.max(within('up'), between))
  }
}

function seasonsDisagree(estimates: Estimate[]): boolean {
  if (estimates.length < 2) return false
  const sorted = [...estimates].sort((a, b) => a.log - b.log)
  const first = sorted[0]!
  const last = sorted[sorted.length - 1]!
  const gap = last.log - first.log
  return gap > Math.log(1.15) && gap > Z95 * Math.hypot(first.up, last.down)
}

/**
 * Compares all lineups of one fight. `rows` may span several seasons, but every
 * row must come from the same boss, stage, encounter and map.
 */
export function rankLineups(rows: EvidenceRow[]): FightComparison {
  const { estimates, anchor } = levelSeasons(rows)
  const teams = new Map<string, EvidenceRow[]>()
  for (const row of rows)
    teams.set(row.team_hash, [...(teams.get(row.team_hash) ?? []), row])

  const scored = [...teams].map(([hash, unsorted]) => {
    const own = estimates.get(hash) ?? []
    const used = new Set(own.map((entry) => entry.season))
    const all = unsorted
      .filter((row) => !used.size || used.has(row.season))
      .sort((a, b) => newestFirst(a.season, b.season))
    return { hash, all, own, score: own.length ? combine(own) : null }
  })
  const recorded = (row: EvidenceRow) => row.run_median ?? row.damage_avg ?? 0
  scored.sort(
    (a, b) =>
      (b.score?.log ?? -Infinity) - (a.score?.log ?? -Infinity) ||
      recorded(b.all[0]!) - recorded(a.all[0]!) ||
      a.hash.localeCompare(b.hash)
  )
  const best = scored[0]?.score ?? null

  const lineups = scored.map(({ hash, all, own, score }, index) => {
    const latest = all[0]!
    const largest = all.reduce((a, b) =>
      (b.players ?? 0) > (a.players ?? 0) ? b : a
    )
    const counted = (largest.players ?? 0) >= MIN_PLAYERS
    const total = (key: 'kills' | 'weak_runs') =>
      all.reduce((sum, row) => sum + (row[key] ?? 0), 0)
    const typical = score && Math.round(Math.exp(score.log))
    const standing: LineupStanding =
      !score || !best
        ? 'few'
        : index === 0
          ? 'best'
          : best.log - score.log <= Z95 * Math.hypot(best.down, score.up)
            ? 'even'
            : 'behind'
    const cautious =
      latest.typical_low ?? latest.run_median ?? latest.damage_avg ?? 0
    return {
      team_hash: hash,
      team_composition: latest.team_composition ?? '',
      meta_team: latest.meta_team,
      planning_damage:
        typical ??
        Math.round(best ? Math.min(cautious, Math.exp(best.log)) : cautious),
      evidence: {
        standing,
        typical,
        low: score && Math.round(Math.exp(score.log - Z95 * score.down)),
        high: score && Math.round(Math.exp(score.log + Z95 * score.up)),
        share: score && best ? Math.exp(score.log - best.log) : null,
        runs: all.reduce(
          (sum, row) => sum + (row.runs ?? row.attack_count ?? 0),
          0
        ),
        kills: total('kills'),
        weak_runs: total('weak_runs'),
        players: counted ? largest.players : null,
        guilds: counted ? largest.guilds : null,
        recorded: {
          season: latest.season,
          p10: (latest.players ?? 0) < MIN_PLAYERS ? null : latest.run_p10,
          median: latest.run_median,
          mean: latest.run_mean ?? latest.damage_avg,
          p90: latest.damage_p90
        },
        seasons: all.map((row) => row.season),
        changed: seasonsDisagree(own)
      }
    }
  })

  const ranked = lineups.filter((row) => row.evidence.standing !== 'few')
  const shown = ranked.length ? ranked : lineups
  return {
    lineups,
    seasons: [
      ...new Set(shown.flatMap((lineup) => lineup.evidence.seasons))
    ].sort(newestFirst),
    ranked_count: ranked.length,
    even_count: ranked.filter((row) => row.evidence.standing === 'even').length,
    reference_power:
      rows.find((row) => row.season === anchor && row.reference_power)
        ?.reference_power ?? null,
    ...variations(lineups)
  }
}

function variations(
  lineups: RankedLineup[]
): Pick<FightComparison, 'alternative' | 'swaps'> {
  const [first, ...others] = lineups.filter(
    (lineup) => lineup.evidence.standing !== 'few'
  )
  if (!first) return { alternative: null, swaps: [] }
  const base = lineupUnits(first.team_composition)
  const swaps: LineupSwap[] = []
  let alternative: string | null = null
  for (const lineup of others) {
    const units = lineupUnits(lineup.team_composition)
    const added = units.heroes.filter((name) => !base.heroes.includes(name))
    const removed = base.heroes.filter((name) => !units.heroes.includes(name))
    if (
      !alternative &&
      base.heroes.length - removed.length <= DIFFERENT_TEAM_HEROES
    )
      alternative = lineup.team_hash
    const sameMow = units.mow === base.mow
    const swap =
      added.length === 1 && removed.length === 1 && sameMow
        ? { out: removed[0]!, in: added[0]! }
        : !added.length && !removed.length && units.mow && base.mow && !sameMow
          ? { out: base.mow, in: units.mow }
          : null
    if (swap)
      swaps.push({
        team_hash: lineup.team_hash,
        ...swap,
        change: (lineup.evidence.share ?? 1) - 1,
        clear: lineup.evidence.standing === 'behind'
      })
  }
  return { alternative, swaps }
}

interface LineupEncounter {
  bossType?: string | null
  boardId?: string | null
  rarityIndex?: number | null
  set?: number | null
  encounterIndex?: number | null
}
type SeasonLineup = { encounters: LineupEncounter[] } | null

const RARITY_LETTER: Record<number, string> = { 4: 'L', 5: 'M' }

/** Map of every Legendary and Mythic fight in a season, by boss, stage, encounter. */
export function seasonMaps(lineup: SeasonLineup): Map<string, string> {
  const maps = new Map<string, string>()
  for (const entry of lineup?.encounters ?? []) {
    const letter = RARITY_LETTER[entry.rarityIndex ?? -1]
    if (!letter || entry.set == null || !entry.bossType || !entry.boardId)
      continue
    maps.set(
      fightKey(
        entry.bossType,
        `${letter}${entry.set + 1}`,
        entry.encounterIndex ?? 0
      ),
      entry.boardId
    )
  }
  return maps
}

export const fightKey = (
  bossType: string,
  raritySet: string | null,
  encounterIndex: number | null
) => `${bossType}|${raritySet ?? ''}|${encounterIndex ?? 0}`

/**
 * The seasons whose results may be compared for each fight of `season`: that
 * season, then earlier ones with the same boss, stage, encounter and map. A
 * fight whose map is unknown is compared within its own season only.
 */
export function comparableSeasons(
  season: number,
  lineupOf: (season: number) => SeasonLineup,
  oldest: number
): Map<string, { map: string; seasons: string[] }> {
  const fights = new Map<string, { map: string; seasons: string[] }>()
  for (const [key, map] of seasonMaps(lineupOf(season)))
    fights.set(key, { map, seasons: [String(season)] })
  for (let earlier = season - 1; earlier >= oldest; earlier--) {
    const maps = seasonMaps(lineupOf(earlier))
    for (const [key, fight] of fights)
      if (fight.seasons.length < MAX_SEASONS && maps.get(key) === fight.map)
        fight.seasons.push(String(earlier))
  }
  return fights
}

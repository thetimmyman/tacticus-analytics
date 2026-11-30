import { formatNumber } from '@/app/lib/utils/number-format'
import { classifyTeamType, type TeamType } from './team-type'

type WarSide = 'offense' | 'defense'
/** The parts of a War Room team the insights read. */
interface MetaTeam {
  side: WarSide
  heroes: { unitId: string; role: 'core' | 'flex' | 'mow' }[]
}

/** [wins, battles]: wins are clears for attack counts and holds for defence counts. */
type Count = [number, number]
export interface MetaInsightsSnapshot {
  version: number
  generatedAt: string
  seasons: number[]
  battles: number
  attackMow: Nested
  defenceMow: Nested
  matchups: Nested
  levelHolds: Nested
}

type Nested = Record<string, Record<string, Count>>

function isNested(value: unknown): value is Nested {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false
  return Object.values(value).every(
    (row) =>
      !!row &&
      typeof row === 'object' &&
      !Array.isArray(row) &&
      Object.values(row).every(
        (c) =>
          Array.isArray(c) &&
          c.length === 2 &&
          c.every((n) => typeof n === 'number' && Number.isFinite(n))
      )
  )
}

/**
 * Validate the row the database builds (public.war_meta_insights.snapshot).
 * Returns null for anything that is not a complete snapshot, so the UI shows
 * "no data" instead of wrong numbers.
 */
export function parseMetaSnapshot(raw: unknown): MetaInsightsSnapshot | null {
  if (!raw || typeof raw !== 'object') return null
  const r = raw as Record<string, unknown>
  if (
    typeof r.generatedAt !== 'string' ||
    typeof r.battles !== 'number' ||
    !Array.isArray(r.seasons) ||
    !r.seasons.every((n) => typeof n === 'number') ||
    !isNested(r.attackMow) ||
    !isNested(r.defenceMow) ||
    !isNested(r.matchups) ||
    !isNested(r.levelHolds)
  )
    return null
  return {
    version: typeof r.version === 'number' ? r.version : 0,
    generatedAt: r.generatedAt,
    seasons: r.seasons as number[],
    battles: r.battles,
    attackMow: r.attackMow,
    defenceMow: r.defenceMow,
    matchups: r.matchups,
    levelHolds: r.levelHolds
  }
}

export interface Rate {
  rate: number
  battles: number
}

const MOW_NAMES: Record<string, string> = {
  tyranBiovore: 'Biovore',
  necroReanimator: 'Reanimator',
  adeptExorcist: 'Exorcist',
  orksRukkatrukk: 'Rukkatrukk',
  tauBroadside: 'Broadside',
  astraOrdnanceBattery: 'Malleus',
  deathCrawler: 'Plagueburst Crawler',
  darkaStormSpeeder: 'Storm Speeder',
  ultraDreadnought: 'Galatian',
  blackForgefiend: 'Forgefiend',
  thousDaemonPrince: 'Daemon Prince'
}

export function mowName(unitId: string): string {
  return MOW_NAMES[unitId] ?? unitId
}

const toRate = ([wins, battles]: Count): Rate => ({
  rate: wins / battles,
  battles
})

/** Lower bound of the 95% Wilson interval for wins/battles. */
export function wilsonLower(wins: number, battles: number, z = 1.96): number {
  if (battles <= 0) return 0
  const p = wins / battles
  const z2 = z * z
  return (
    (p +
      z2 / (2 * battles) -
      z * Math.sqrt((p * (1 - p)) / battles + z2 / (4 * battles * battles))) /
    (1 + z2 / battles)
  )
}

function heroIds(team: Pick<MetaTeam, 'heroes'>) {
  return team.heroes.filter((h) => h.role !== 'mow').map((h) => h.unitId)
}

export function teamTypeOf(team: Pick<MetaTeam, 'heroes'>): TeamType | null {
  return classifyTeamType(heroIds(team))
}

export interface MowOption extends Rate {
  unitId: string
}

export interface MowAdvice {
  teamType: TeamType
  side: WarSide
  /** The team's MoW and its record, or null when it has none or too few battles. */
  current: (MowOption & { unitId: string }) | null
  currentUnitId: string | null
  best: MowOption
  /** Points the best MoW gains over the current one (null when there is no current record). */
  gain: number | null
  /** 'clear': the best MoW beats the current one even at the bottom of its 95% range. */
  confidence: 'clear' | 'small'
}

/** Minimum gain, in rate points, before a MoW change is suggested. */
export const MIN_MOW_GAIN = 0.015

/**
 * Suggest a MoW for a team when the snapshot shows a better one for its team
 * type. Returns null when the team type is unknown, the snapshot has too few
 * battles, or the team already uses the best (or a near-equal) MoW.
 */
export function mowAdvice(
  team: Pick<MetaTeam, 'heroes' | 'side'>,
  snapshot: MetaInsightsSnapshot
): MowAdvice | null {
  const teamType = teamTypeOf(team)
  if (!teamType) return null
  const table = (
    team.side === 'offense' ? snapshot.attackMow : snapshot.defenceMow
  )[teamType]
  if (!table) return null
  const options = Object.entries(table).map(([unitId, c]) => ({
    unitId,
    ...toRate(c),
    lower: wilsonLower(c[0], c[1])
  }))
  if (options.length === 0) return null
  const best = options.reduce((a, b) => (b.rate > a.rate ? b : a))
  const currentUnitId =
    team.heroes.find((h) => h.role === 'mow')?.unitId ?? null
  if (currentUnitId === best.unitId) return null
  const current = options.find((o) => o.unitId === currentUnitId) ?? null
  const gain = current ? best.rate - current.rate : null
  if (gain !== null && gain < MIN_MOW_GAIN) return null
  const baseline = current?.rate ?? weightedRate(options)
  return {
    teamType,
    side: team.side,
    current: current
      ? { unitId: current.unitId, rate: current.rate, battles: current.battles }
      : null,
    currentUnitId,
    best: { unitId: best.unitId, rate: best.rate, battles: best.battles },
    gain,
    confidence: best.lower > baseline ? 'clear' : 'small'
  }
}

function weightedRate(options: Rate[]) {
  const battles = options.reduce((s, o) => s + o.battles, 0)
  return options.reduce((s, o) => s + o.rate * o.battles, 0) / battles
}

/** Attacker clear rate for one attack type into one defence type. */
export function matchupRate(
  attack: TeamType,
  defence: string,
  snapshot: MetaInsightsSnapshot
): Rate | null {
  const c = snapshot.matchups[attack]?.[defence]
  return c ? toRate(c) : null
}

/** Defence types with matchup data, most battles first. */
export function defenceTypes(snapshot: MetaInsightsSnapshot): string[] {
  const totals = new Map<string, number>()
  for (const row of Object.values(snapshot.matchups))
    for (const [defence, [, battles]] of Object.entries(row))
      totals.set(defence, (totals.get(defence) ?? 0) + battles)
  return [...totals.entries()].sort((a, b) => b[1] - a[1]).map(([d]) => d)
}

/** How often the defence holds across all attacks in the snapshot. */
export function defenceHoldRate(
  defence: string,
  snapshot: MetaInsightsSnapshot
): Rate | null {
  let clears = 0
  let battles = 0
  for (const row of Object.values(snapshot.matchups)) {
    const c = row[defence]
    if (c) {
      clears += c[0]
      battles += c[1]
    }
  }
  return battles ? { rate: 1 - clears / battles, battles } : null
}

export interface RankedAttack<T> {
  team: T
  teamType: TeamType | null
  matchup: Rate | null
}

/**
 * Rank offense teams by their team type's clear rate into `defence`.
 * Teams without a type or without matchup data keep their order at the end.
 */
export function rankAttacksAgainst<T extends Pick<MetaTeam, 'heroes'>>(
  teams: readonly T[],
  defence: string,
  snapshot: MetaInsightsSnapshot
): RankedAttack<T>[] {
  return teams
    .map((team, index) => {
      const teamType = teamTypeOf(team)
      return {
        team,
        teamType,
        matchup: teamType ? matchupRate(teamType, defence, snapshot) : null,
        index
      }
    })
    .sort((a, b) => {
      if (a.matchup && b.matchup)
        return b.matchup.rate - a.matchup.rate || a.index - b.index
      if (a.matchup || b.matchup) return a.matchup ? -1 : 1
      return a.index - b.index
    })
    .map(({ team, teamType, matchup }) => ({ team, teamType, matchup }))
}

/** Battlefield levels present in the snapshot, ascending. */
export function battlefieldLevels(snapshot: MetaInsightsSnapshot): string[] {
  const levels = new Set<string>()
  for (const row of Object.values(snapshot.levelHolds))
    for (const level of Object.keys(row)) levels.add(level)
  return [...levels].sort((a, b) => Number(a) - Number(b))
}

/** Hold rate per battlefield level for one defence type (null where too few battles). */
export function levelHolds(
  defence: TeamType,
  snapshot: MetaInsightsSnapshot
): Record<string, Rate | null> {
  const row = snapshot.levelHolds[defence] ?? {}
  return Object.fromEntries(
    battlefieldLevels(snapshot).map((level) => [
      level,
      row[level] ? toRate(row[level]) : null
    ])
  )
}

/** Rate below which an attack is flagged as likely to bounce. */
export const BOUNCE_RISK_RATE = 0.7

/** Battle counts with a fixed thousands separator (same text on server and client). */
export function formatCount(n: number): string {
  return formatNumber(Math.round(n), { locale: 'en-US' })
}

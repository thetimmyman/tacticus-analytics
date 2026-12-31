import type { Database } from '@tacticus/app-core/database.generated'
export type BattleRow = Pick<
  Database['public']['Tables']['EOT_GR_data']['Row'],
  | 'encounterType'
  | 'encounterId'
  | 'encounterIndex'
  | 'damageDealt'
  | 'damageType'
  | 'maxHp'
  | 'remainingHp'
  | 'Season'
  | 'startedOn'
  | 'completedOn'
>

type Batch = (rows: Float64Array, seasons: number) => Float64Array
const DAY = 86400000
const BATTLE = 1,
  BOMB = 2,
  PRIME = 4,
  SIDE = 8,
  RECENT = 16

// Shared six-number layout with achievements.rs. Season zero is unscoped.
// Missing days and HP use NaN so epoch day and zero remaining HP stay distinct.
export function raidHistory(
  rows: BattleRow[],
  now: number,
  batch: Batch | null
) {
  const seasons = new Map<string, number>()
  const packed = batch ? new Float64Array(rows.length * 6) : null
  const days = new Set<number>()
  const groups: {
    damage: number
    count: number
    kills: number
    days: Set<number>
  }[] = []
  let battleTokenCount = 0,
    bombCount = 0,
    totalDamage = 0,
    bestHit = 0,
    bestBomb = 0
  let killCount = 0,
    primeKills = 0,
    sideBossKills = 0,
    perfectHits = 0,
    nearMisses = 0,
    recentSubmissionCount = 0
  function accumulate(
    id: number,
    day: number,
    damage: number,
    hp: number,
    max: number,
    flags: number
  ) {
    if (Number.isFinite(day)) days.add(day)
    if (id) {
      const group = (groups[id - 1] ??= {
        damage: 0,
        count: 0,
        kills: 0,
        days: new Set<number>()
      })
      group.damage += damage
      group.count++
      if (hp === 0) group.kills++
      if (Number.isFinite(day)) group.days.add(day)
    }
    totalDamage += damage
    if (flags & BATTLE) {
      battleTokenCount++
      bestHit = Math.max(bestHit, damage)
    }
    if (flags & BOMB) {
      bombCount++
      bestBomb = Math.max(bestBomb, damage)
    }
    if (flags & RECENT) recentSubmissionCount++
    if (hp === 0) {
      killCount++
      if (flags & PRIME) primeKills++
      if (flags & SIDE) sideBossKills++
      if (max > 0 && damage >= max) perfectHits++
    } else if (max > 0 && hp > 0 && hp / max <= 0.05) nearMisses++
  }
  let offset = 0
  for (const row of rows) {
    const season = row.Season
    let id = 0
    if (season) {
      id = seasons.get(season) ?? 0
      if (!id) {
        id = seasons.size + 1
        seasons.set(season, id)
      }
    }
    const start = row.startedOn
    const timestamp = start ?? row.completedOn
    const time = timestamp ? Date.parse(timestamp) : NaN
    const day = Math.floor(time / DAY)
    const rawDamage = row.damageDealt
    const damage =
      typeof rawDamage === 'number' && Number.isFinite(rawDamage)
        ? rawDamage
        : 0
    const hp = row.remainingHp ?? NaN
    const max = row.maxHp ?? NaN
    let flags =
      row.damageType === 'Battle'
        ? BATTLE
        : row.damageType === 'Bomb'
          ? BOMB
          : 0
    if (row.encounterType === 'prime' || row.encounterType === 'Prime')
      flags |= PRIME
    if ((row.encounterId ?? row.encounterIndex ?? 0) > 0) flags |= SIDE
    if (start && now - time <= 14 * DAY) flags |= RECENT
    if (packed) {
      packed[offset++] = id
      packed[offset++] = day
      packed[offset++] = damage
      packed[offset++] = hp
      packed[offset++] = max
      packed[offset++] = flags
    } else accumulate(id, day, damage, hp, max, flags)
  }
  const base = { seasonCount: seasons.size, submissionCount: rows.length }
  if (batch && packed) {
    try {
      const out = batch(packed, seasons.size)
      const stats = decodeStats(out, rows.length, seasons.size)
      if (stats) return { seasons, stats: { ...base, ...stats } }
    } catch {
      // Replay the normalized input on a trap without parsing history again.
    }
    for (let i = 0; i < packed.length; i += 6)
      accumulate(
        packed[i]!,
        packed[i + 1]!,
        packed[i + 2]!,
        packed[i + 3]!,
        packed[i + 4]!,
        packed[i + 5]!
      )
  }
  let maxSeasonDamage = 0,
    maxSeasonSubmissions = 0,
    maxSweepsInSeason = 0,
    maxActiveDaysInSeason = 0
  for (const group of groups) {
    maxSeasonDamage = Math.max(maxSeasonDamage, group.damage)
    maxSeasonSubmissions = Math.max(maxSeasonSubmissions, group.count)
    maxSweepsInSeason = Math.max(maxSweepsInSeason, group.kills)
    maxActiveDaysInSeason = Math.max(maxActiveDaysInSeason, group.days.size)
  }
  return {
    seasons,
    stats: {
      ...base,
      battleTokenCount,
      bombCount,
      totalDamage,
      bestHit,
      bestBomb,
      maxSeasonDamage,
      maxSeasonSubmissions,
      killCount,
      primeKills,
      sideBossKills,
      maxSweepsInSeason,
      perfectHits,
      nearMisses,
      activeDaysAllTime: days.size,
      maxActiveDaysInSeason,
      recentSubmissionCount
    }
  }
}

// Reject incomplete or inconsistent output before it reaches unlock persistence.
function decodeStats(out: Float64Array, count: number, seasons: number) {
  if (!(out instanceof Float64Array) || out.length !== 16) return null
  const stats = {
    battleTokenCount: out[0]!,
    bombCount: out[1]!,
    totalDamage: out[2]!,
    bestHit: out[3]!,
    bestBomb: out[4]!,
    maxSeasonDamage: out[5]!,
    maxSeasonSubmissions: out[6]!,
    killCount: out[7]!,
    primeKills: out[8]!,
    sideBossKills: out[9]!,
    maxSweepsInSeason: out[10]!,
    perfectHits: out[11]!,
    nearMisses: out[12]!,
    activeDaysAllTime: out[13]!,
    maxActiveDaysInSeason: out[14]!,
    recentSubmissionCount: out[15]!
  }
  if (
    !out.every((value, i) =>
      i >= 2 && i <= 5
        ? Number.isFinite(value) && (i === 2 || value >= 0)
        : Number.isInteger(value) && value >= 0 && value <= count
    ) ||
    stats.battleTokenCount + stats.bombCount > count ||
    stats.primeKills > stats.killCount ||
    stats.sideBossKills > stats.killCount ||
    stats.perfectHits > stats.killCount ||
    stats.nearMisses + stats.killCount > count ||
    stats.maxSweepsInSeason >
      Math.min(stats.killCount, stats.maxSeasonSubmissions) ||
    stats.maxActiveDaysInSeason >
      Math.min(stats.activeDaysAllTime, stats.maxSeasonSubmissions) ||
    stats.maxSeasonSubmissions > 0 !== seasons > 0
  )
    return null
  return stats
}

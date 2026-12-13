import type { BossPerformanceMetric } from '@/app/lib/hooks/queries'
import type {
  DamageByBossLoopResult,
  TokenUsageByLoopResult
} from '@/app/lib/data/dashboard-calculations'
import type { LapTrend, TopStats } from './types'

export interface ReportHit {
  displayName: string | null
  Name: string | null
  encounterId: number | null
  damageDealt: number | null
  remainingHp: number | null
  maxHp: number | null
  loopIndex: number | null
  startedOn: string | null
  completedOn: string | null
  timestamp: string | null
}

export interface StageContext {
  level: string
  rarity: string
  set: number
  bossName: string
}

function group<T, K>(rows: T[], keyFor: (row: T) => K) {
  const groups = new Map<K, T[]>()
  for (const row of rows) {
    const key = keyFor(row)
    const members = groups.get(key) ?? []
    members.push(row)
    groups.set(key, members)
  }
  return groups
}

// Match the overview. A partial finish uses a main token but does not
// measure a player's full hit. A one-shot does. Prime hits use all positives.
function scored(row: ReportHit) {
  const damage = row.damageDealt ?? 0
  if (damage <= 0) return false
  if (row.encounterId) return true
  return !((row.remainingHp ?? 0) === 0 && (row.maxHp ?? 0) > damage)
}

function totals(rows: ReportHit[]) {
  let totalDamage = 0,
    hitCount = 0,
    maxHit = 0
  for (const row of rows) {
    if (!scored(row)) continue
    const damage = row.damageDealt ?? 0
    hitCount++
    totalDamage += damage
    maxHit = Math.max(maxHit, damage)
  }
  return {
    tokenCount: rows.length,
    hitCount,
    totalDamage,
    maxHit,
    avgDamage: hitCount ? totalDamage / hitCount : 0
  }
}

export function byPlayer(rows: ReportHit[]) {
  return [...group(rows, (row) => row.displayName ?? '')]
    .map(([displayName, attempts]) => ({ displayName, ...totals(attempts) }))
    .filter((item) => item.hitCount > 0)
    .sort(
      (a, b) =>
        b.totalDamage - a.totalDamage ||
        a.displayName.localeCompare(b.displayName, 'en-US')
    )
}

function measuredTime(rows: ReportHit[]) {
  let hasTiming = true
  let start = Infinity,
    end = -Infinity,
    finalHp: number | null = null,
    maxHp = 0,
    damage = 0
  for (const row of rows) {
    if (!(row.damageDealt && row.damageDealt > 0)) continue
    const from = Date.parse(row.startedOn ?? row.timestamp ?? '')
    const to = Date.parse(row.completedOn ?? row.timestamp ?? '')
    if (!Number.isFinite(from) || !Number.isFinite(to) || to < from)
      hasTiming = false
    if (from < start) start = from
    if (to >= end) {
      end = to
      finalHp = row.remainingHp
    }
    damage += row.damageDealt
    maxHp = Math.max(maxHp, row.maxHp ?? 0)
  }
  const complete =
    (finalHp != null && finalHp <= 0) || (maxHp > 0 && damage >= maxHp)
  const minutes = hasTiming && end > start ? (end - start) / 60000 : null
  return {
    startTime:
      hasTiming && Number.isFinite(start)
        ? new Date(start).toISOString()
        : null,
    endTime:
      hasTiming && Number.isFinite(end) ? new Date(end).toISOString() : null,
    clearMinutes: complete ? minutes : null
  }
}

export type TargetMetric = BossPerformanceMetric & {
  tokenCount: number
  tokensByLoop: Record<number, number>
  clearByLoop: Record<number, number>
  averageClear: number | null
  lastClear: number | null
  damagePerHour: number | null
}

export interface ScoredLap {
  loop: number
  label: number
  tokenCount: number
  hitCount: number
  avgDamage: number
  maxHit: number
  totalDamage: number
  rows: ReportHit[]
  previous: number | null
  change: number | null
}

export interface StageReport {
  laps: ScoredLap[]
  metrics: TargetMetric[]
  damage: Omit<DamageByBossLoopResult, 'detailedData'> & {
    detailedData: Array<
      DamageByBossLoopResult['detailedData'][number] & { encounterId: number }
    >
  }
  tokens: TokenUsageByLoopResult
  mainTokens: number
  primeTokens: number
}

const loopKey = (row: ReportHit) => row.loopIndex ?? 0

export function makeStageReport(
  rows: ReportHit[],
  scope: StageContext,
  lapNumber: (raw: number) => number
): StageReport {
  const tokens: TokenUsageByLoopResult = {}
  const laps: ScoredLap[] = []
  const metrics: TargetMetric[] = []
  const damage: StageReport['damage'] = {
    data: [],
    bosses: [],
    detailedData: []
  }
  const encounters = group(rows, (row) => row.encounterId ?? 0)
  const mainTokens = encounters.get(0)?.length ?? 0
  const valuesByLoop = new Map<number, DamageByBossLoopResult['data'][number]>()
  for (const [id, attempts] of [...encounters].sort(([a], [b]) => a - b)) {
    const target = id
      ? attempts.find((hit) => hit.Name)?.Name || 'Prime ' + id
      : scope.bossName
    const key = scope.level + ' ' + target
    const stats = totals(attempts)
    const tokensByLoop: Record<number, number> = {},
      clearByLoop: Record<number, number> = {}
    let minutes = 0,
      clearDamage = 0,
      clears = 0
    let lastClear: number | null = null,
      maxHp = 0
    for (const row of attempts) maxHp = Math.max(maxHp, row.maxHp ?? 0)
    for (const [loop, entries] of [...group(attempts, loopKey)].sort(
      ([a], [b]) => a - b
    )) {
      const label = lapNumber(loop)
      const usage = (tokens[loop] ??= {
        bosses: 0,
        primes: 0,
        rarities: [scope.rarity],
        displayLoop: label
      })
      if (id) usage.primes += entries.length
      else usage.bosses += entries.length
      tokensByLoop[loop] = entries.length
      const scores = totals(entries)
      if (!scores.hitCount) continue
      const { startTime, endTime, clearMinutes } = measuredTime(entries)
      if (clearMinutes != null) {
        clearByLoop[loop] = clearMinutes
        minutes += clearMinutes
        clears++
        clearDamage += scores.totalDamage
        lastClear = clearMinutes
      }
      if (!id) {
        const prev = laps.at(-1)
        laps.push({
          loop,
          label,
          ...scores,
          rows: entries,
          previous: prev?.label ?? null,
          change: prev ? scores.avgDamage - prev.avgDamage : null
        })
      }
      damage.detailedData.push({
        loop,
        encounterId: id,
        bossName: key,
        avgDamage: scores.avgDamage,
        maxDamage: scores.maxHit,
        totalDamage: scores.totalDamage,
        hitCount: scores.hitCount,
        startTime,
        endTime,
        isPrime: id > 0
      })
      const values = valuesByLoop.get(loop) ?? { loop }
      valuesByLoop.set(loop, { ...values, [key]: scores.avgDamage })
    }
    if (!stats.hitCount) continue
    damage.bosses.push(key)
    metrics.push({
      bossName: target,
      Name: target,
      rarity: scope.rarity,
      tier: null,
      set: scope.set,
      encounterId: id,
      avgDamage: stats.avgDamage,
      maxDamage: stats.maxHit,
      hitCount: stats.hitCount,
      tokensByLoop,
      clearByLoop,
      tokenCount: stats.tokenCount,
      totalDamage: stats.totalDamage,
      maxHp,
      averageClear: clears ? minutes / clears : null,
      lastClear,
      damagePerHour: minutes ? (clearDamage * 60) / minutes : null
    })
  }
  damage.data = [...valuesByLoop.values()].sort((a, b) => a.loop - b.loop)
  return {
    laps,
    metrics,
    damage,
    tokens,
    mainTokens,
    primeTokens: rows.length - mainTokens
  }
}

export function matchesSummary(
  report: StageReport,
  summary: LapTrend[],
  counts: Pick<TopStats, 'totalBossTokens' | 'totalPrimeTokens'>
) {
  if (
    report.mainTokens !== counts.totalBossTokens ||
    report.primeTokens !== counts.totalPrimeTokens ||
    report.laps.length !== summary.length
  )
    return false
  // The summary is always the raw loop plus one, even in seasons with a
  // different display convention. Never use a formatted label as a join key.
  return report.laps.every((lap) => {
    const row = summary.find((point) => point.lap === lap.loop + 1)
    return (
      row?.tokenCount === lap.tokenCount &&
      Math.abs(lap.avgDamage - row.avgDamage) < 0.000001
    )
  })
}

export type LapMetric = 'avgDamage' | 'tokenCount'
export function chartPositions(laps: ScoredLap[], metric: LapMetric) {
  const first = laps[0]?.label ?? 0
  const last = laps.at(-1)?.label ?? first
  const scale = Math.max(1, ...laps.map((lap) => lap[metric]))
  return laps.map((lap) => ({
    ...lap,
    x: last === first ? 50 : (100 * (lap.label - first)) / (last - first),
    y: 100 - (100 * lap[metric]) / scale
  }))
}

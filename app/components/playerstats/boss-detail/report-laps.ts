import { lapNumbering } from '@/app/components/dashboard-summary/lap-numbering'
import { getBossDisplayName } from '@/app/lib/resolvers/boss-identity'
import type {
  DamageByBossLoopResult,
  PlayerDamageByBossLoopResult
} from '@/app/lib/data/dashboard-calculations'
import { VS_GUILD_NA } from '../hooks/useGuildComparisonOverlay'
import type { BossStatDetail } from '../types'

export type TargetLap = PlayerDamageByBossLoopResult['detailedData'][number]
export type GuildLap = DamageByBossLoopResult['detailedData'][number]

export function targetName(key: string) {
  return key.replace(/_[^_]+_\d+$/, '').replace(/_[CEULRM]$/, '')
}

export function lapTargetLabel(bossName: string) {
  const prefix = bossName.match(/^([ML]\d+)\s+(.+)$/)
  return prefix?.[2]
    ? prefix[1] + ' ' + getBossDisplayName(prefix[2])
    : getBossDisplayName(bossName)
}

function interval(rows: GuildLap[]) {
  const start = Math.min(
    ...rows
      .flatMap((row) => (row.startTime ? [Date.parse(row.startTime)] : []))
      .filter(Number.isFinite)
  )
  const end = Math.max(
    ...rows
      .flatMap((row) => (row.endTime ? [Date.parse(row.endTime)] : []))
      .filter(Number.isFinite)
  )
  return end >= start ? (end - start) / 1000 : null
}

export function relativeChange(
  current: number | null,
  previous?: number | null
) {
  if (current == null || !previous || previous <= 0) return null
  return (current / previous - 1) * 100
}

function group<T extends GuildLap>(rows: T[]) {
  const grouped = new Map<number, T[]>()
  for (const row of rows) {
    const list = grouped.get(row.loop)
    if (list) list.push(row)
    else grouped.set(row.loop, [row])
  }
  return grouped
}
function summarize(rows: GuildLap[]) {
  const total = rows.reduce((sum, row) => sum + row.totalDamage, 0)
  const hits = rows.reduce((sum, row) => sum + row.hitCount, 0)
  return { total, hits, average: hits ? total / hits : null }
}

export function playerLaps(player: TargetLap[], guild: GuildLap[]) {
  const all = [...new Set([...guild, ...player].map((row) => row.loop))].sort(
    (a, b) => a - b
  )
  const display = guild.length
    ? lapNumbering(guild.map((row) => row.loop))
    : (raw: number) => (all.includes(0) ? raw + 1 : raw)
  const byPlayer = group(player)
  const byGuild = group(guild)
  // Keep the full guild season for numbering and chart gaps. Missing hits
  // are absent observations, including a lap with only a crash.
  function timeline(target?: Pick<GuildLap, 'bossName' | 'isPrime'>) {
    const matches = (row: GuildLap) =>
      !target ||
      (row.bossName === target.bossName && row.isPrime === target.isPrime)
    return all.map((loop) => {
      const entries = (byPlayer.get(loop) ?? [])
        .filter(matches)
        .sort((a, b) => b.totalDamage - a.totalDamage)
      const team = (byGuild.get(loop) ?? []).filter(matches)
      const record = summarize(entries)
      return {
        ...record,
        loop,
        lap: display(loop),
        entries,
        seconds: interval(entries),
        best: record.hits
          ? Math.max(...entries.map((entry) => entry.maxDamage))
          : null,
        guild: summarize(team).average
      }
    })
  }
  function targetHistory(bossName: string, isPrime: boolean) {
    return player
      .filter((row) => row.bossName === bossName && row.isPrime === isPrime)
      .sort((a, b) => a.loop - b.loop)
      .map((row) => ({
        ...row,
        lap: display(row.loop),
        seconds: interval([row])
      }))
  }
  return { timeline, targetHistory }
}

export type PlayerLaps = ReturnType<typeof playerLaps>
export type LapSummary = ReturnType<PlayerLaps['timeline']>[number]
export type LapRecord = ReturnType<PlayerLaps['targetHistory']>[number]

/** Reconstruct the season baseline from the target's score. */
export function lapScore(row: LapRecord, stats: BossStatDetail) {
  if (
    stats.vsGuildAvg === VS_GUILD_NA ||
    !row.hitCount ||
    !stats.avgDamage ||
    stats.vsGuildAvg <= -100
  )
    return null
  const value = (row.avgDamage * (1 + stats.vsGuildAvg / 100)) / stats.avgDamage
  return Number.isFinite(value) ? value : null
}

'use client'

import { loadWarRange, loadWarAttempts } from '@/app/lib/war/war-range'
import { guildRosterQuery } from '@/app/lib/data/guild-roster'

import { useQuery } from '@tanstack/react-query'
import { dbClient } from '@/app/lib/db/client'
import {
  countMedicaeForRow,
  inferAttackerUnitsLost,
  isAttemptWin,
  isFailedAttack
} from '@/app/lib/war/battle-signals'
import {
  cleanupAttemptKey,
  detectCleanupAttempts,
  attemptPlayerId
} from '@/app/lib/war/zone-chronology'

import { measureBattles, type BattleMetrics } from '../war-metrics'
import type {
  WarRow,
  RangeOption,
  WarMember,
  AttemptRow,
  WarPointsRow,
  WarPointsSummary
} from '../war-analytics-types'
export type {
  WarRow,
  RangeOption,
  WarMember,
  AttemptRow,
  WarPointsRow,
  WarPointsSummary,
  PlayerActivity,
  PlayerAgg
} from '../war-analytics-types'
export { isAttemptWin }
const TOKENS_PER_WAR = 10

/**
 * Atk: 7 perfect oneshot, 6 oneshot 1-loss, 5 oneshot 2+ losses, 5 cleanup, 1 failed. Buf: +2 per active
 * medicae zone (max +4) on wins; failed on medicae = +1/+1. Bon: 5 for 9/10 wins, 10 for 10/10. Pen: -1 per unused token (10/war).
 */
const EMPTY_WAR_POINTS_ROW = {
  wars: 0,
  attempts: 0,
  total: 0,
  atk: 0,
  buf: 0,
  bon: 0,
  tok: 0,
  suc: 0,
  cnt16: 0,
  cnt14: 0,
  cnt12: 0,
  cnt11: 0,
  cln: 0,
  failN: 0,
  failM: 0
} as const

export const buildWarPointsScore = (
  attempts: AttemptRow[],
  allMembers: WarMember[] = []
): WarPointsSummary => {
  const labelById = new Map<string, string>(
    allMembers.map((m) => [m.playerId, m.label])
  )
  const guildAttempts = attempts.filter((a) => a.is_guild_member === true)
  if (guildAttempts.length === 0) {
    const zeroes: WarPointsRow[] = [...allMembers]
      .sort((a, b) => a.label.localeCompare(b.label))
      .map((m) => ({
        playerId: m.playerId,
        player: m.label,
        ...EMPTY_WAR_POINTS_ROW
      }))
    return { players: zeroes, chartMax: 0, totalAttempts: 0 }
  }

  // A zone starts FRESH, a failure makes it WEAKENED, and the first win on WEAKENED is a cleanup.
  const cleanupAttempts = detectCleanupAttempts(guildAttempts)

  // Label: roster name, else battle name (ex-members), else the id.
  type PwStats = {
    playerId: string
    warId: string
    atk: number
    buf: number
    suc: number
    totalAttempts: number
    cnt16: number
    cnt14: number
    cnt12: number
    cnt11: number
    cln: number
    failN: number
    failM: number
  }
  const playerWarMap = new Map<string, PwStats>()
  const labelByPlayerId = new Map<string, string>()

  for (const a of guildAttempts) {
    const playerId = attemptPlayerId(a)
    if (!labelByPlayerId.has(playerId)) {
      const battleName = a.player_name?.trim()
      labelByPlayerId.set(
        playerId,
        labelById.get(playerId) ?? (battleName ? battleName : playerId)
      )
    }
    const warId = a.war_id
    const key = `${playerId}:${warId}`
    if (!playerWarMap.has(key)) {
      playerWarMap.set(key, {
        playerId,
        warId,
        atk: 0,
        buf: 0,
        suc: 0,
        totalAttempts: 0,
        cnt16: 0,
        cnt14: 0,
        cnt12: 0,
        cnt11: 0,
        cln: 0,
        failN: 0,
        failM: 0
      })
    }
    const pw = playerWarMap.get(key)!
    pw.totalAttempts += 1

    const medicaeCount = countMedicaeForRow(a)
    const attemptKey = cleanupAttemptKey(a)

    if (isFailedAttack(a)) {
      if (medicaeCount > 0) {
        pw.atk += 1
        pw.buf += 1
        pw.failM += 1
      } else {
        pw.atk += 1
        pw.failN += 1
      }
    } else {
      pw.suc += 1
      const isCleanup = cleanupAttempts.has(attemptKey)
      if (isCleanup) {
        pw.atk += 5
        pw.cln += 1
      } else {
        const lost = inferAttackerUnitsLost(a)
        if (lost === 0) {
          pw.atk += 7
          pw.cnt16 += 1
        } else if (lost === 1) {
          pw.atk += 6
          pw.cnt14 += 1
        } else if (lost === 2) {
          pw.atk += 5
          pw.cnt12 += 1
        } else {
          pw.atk += 5
          pw.cnt11 += 1
        }
      }
      if (medicaeCount > 0) pw.buf += medicaeCount * 2
    }
  }

  const playerTotals = new Map<
    string,
    Omit<WarPointsRow, 'player' | 'playerId'>
  >()

  for (const [, pw] of playerWarMap) {
    const bon = pw.suc >= 10 ? 10 : pw.suc === 9 ? 5 : 0
    const tok = -Math.max(0, TOKENS_PER_WAR - pw.totalAttempts)
    const warTotal = pw.atk + pw.buf + bon + tok

    const existing = playerTotals.get(pw.playerId)
    if (!existing) {
      playerTotals.set(pw.playerId, {
        wars: 1,
        attempts: pw.totalAttempts,
        total: warTotal,
        atk: pw.atk,
        buf: pw.buf,
        bon,
        tok,
        suc: pw.suc,
        cnt16: pw.cnt16,
        cnt14: pw.cnt14,
        cnt12: pw.cnt12,
        cnt11: pw.cnt11,
        cln: pw.cln,
        failN: pw.failN,
        failM: pw.failM
      })
    } else {
      existing.wars += 1
      existing.attempts += pw.totalAttempts
      existing.total += warTotal
      existing.atk += pw.atk
      existing.buf += pw.buf
      existing.bon += bon
      existing.tok += tok
      existing.suc += pw.suc
      existing.cnt16 += pw.cnt16
      existing.cnt14 += pw.cnt14
      existing.cnt12 += pw.cnt12
      existing.cnt11 += pw.cnt11
      existing.cln += pw.cln
      existing.failN += pw.failN
      existing.failM += pw.failM
    }
  }

  const players: WarPointsRow[] = [...playerTotals.entries()]
    .map(([playerId, s]) => ({
      playerId,
      player: labelByPlayerId.get(playerId) ?? 'Player',
      ...s
    }))
    .sort((a, b) => b.total - a.total)

  const participatedIds = new Set(players.map((p) => p.playerId))
  const absentees: WarPointsRow[] = allMembers
    .filter((m) => !participatedIds.has(m.playerId))
    .sort((a, b) => a.label.localeCompare(b.label))
    .map((m) => ({
      playerId: m.playerId,
      player: m.label,
      ...EMPTY_WAR_POINTS_ROW
    }))

  const chartMax = players.reduce((max, p) => Math.max(max, p.total), 0)
  return {
    players: [...players, ...absentees],
    chartMax,
    totalAttempts: guildAttempts.length
  }
}

// Module-level for a stable identity so downstream memos do not invalidate.
export const EMPTY_WAR_POINTS_SUMMARY: WarPointsSummary = buildWarPointsScore(
  []
)

export type WarAnalyticsData = BattleMetrics & {
  seasons: number[]
  wars: WarRow[]
  attempts: AttemptRow[]
  allMembers: WarMember[]
  warPoints: WarPointsSummary
}
export function useWarAnalyticsData(guildCode: string, range: RangeOption) {
  return useQuery<WarAnalyticsData>({
    queryKey: ['war-analytics', guildCode, range],
    queryFn: async () => {
      const supabase = dbClient()
      const { wars, seasons } = await loadWarRange(supabase, guildCode, range)
      const ids = wars.map((w) => w.war_id).filter((id): id is string => !!id)
      const [attempts, roster] = ids.length
        ? await Promise.all([
            loadWarAttempts(supabase, guildCode, ids),
            guildRosterQuery<{
              player_id: string | null
              display_name: string | null
            }>(supabase, guildCode, 'player_id, display_name')
          ])
        : ([[], null] as const)
      if (roster?.error) throw roster.error
      const labels = new Map<string, string>()
      for (const member of roster?.data ?? []) {
        const key = member.player_id?.trim()
        if (key && member.display_name && !labels.has(key))
          labels.set(key, member.display_name)
      }
      const allMembers = [...labels].map(([playerId, label]) => ({
        playerId,
        label
      }))
      const battles = attempts as AttemptRow[]
      return {
        wars,
        seasons,
        attempts: battles,
        allMembers,
        warPoints: buildWarPointsScore(battles, allMembers),
        ...measureBattles(wars, battles, allMembers)
      }
    },
    enabled: !!guildCode,
    staleTime: 60 * 1000
  })
}

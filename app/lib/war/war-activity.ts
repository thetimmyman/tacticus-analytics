import type {
  GuildWarActivityLog,
  LokiZoneData,
  ParserLogger
} from './war-payload-types'
import { plannerBatch } from '../../../packages/solver-core/src/wasmLoader.ts'

export const isNonEmptyString = (value: unknown): value is string =>
  typeof value === 'string' && value.trim().length > 0

export const normalizePlayerId = (value: string): string =>
  value.trim().toLowerCase()

/** Backfills `battlefield_level` when the snapshot lacks it; the latest `battlefieldSelected` wins. */
export const extractBattlefieldLevelFromActivityLogs = (
  logs: GuildWarActivityLog[]
): number | undefined => {
  if (!Array.isArray(logs)) return undefined
  let latest: { level: number; createdOn: number } | undefined
  for (const log of logs) {
    if (log?.type !== 'battlefieldSelected') continue
    const candidate = (log as unknown as { battlefieldLevel?: unknown })
      .battlefieldLevel
    if (typeof candidate !== 'number' || !Number.isFinite(candidate)) continue
    const createdOnRaw = (log as unknown as { createdOn?: unknown }).createdOn
    const createdOn =
      typeof createdOnRaw === 'number' && Number.isFinite(createdOnRaw)
        ? createdOnRaw
        : 0
    if (!latest || createdOn >= latest.createdOn) {
      latest = { level: candidate, createdOn }
    }
  }
  return latest?.level
}

export const calculateScoresFromZones = (
  zones: LokiZoneData[],
  ourPlayerIds: Set<string>,
  ourTeamIndex?: number,
  logger?: ParserLogger
): { ourScore: number; opponentScore: number } => {
  let ourScore = 0
  let opponentScore = 0

  // Roster membership lags, and crediting a missing member to the opponent can flip a win, so prefer
  // the attempt's teamIndex whenever ourTeamIndex is known (positive; 0/undefined means unknown).
  const canUseTeamIndex =
    typeof ourTeamIndex === 'number' &&
    Number.isInteger(ourTeamIndex) &&
    ourTeamIndex > 0

  for (const zone of zones) {
    for (const attempt of zone.attempts) {
      const score = attempt.scoreEarned || 0
      if (canUseTeamIndex && typeof attempt.teamIndex === 'number') {
        if (attempt.teamIndex === ourTeamIndex) {
          ourScore += score
        } else {
          opponentScore += score
        }
        continue
      }
      const normalizedPlayerId = isNonEmptyString(attempt.playerId)
        ? normalizePlayerId(attempt.playerId)
        : null
      if (normalizedPlayerId && ourPlayerIds.has(normalizedPlayerId)) {
        ourScore += score
      } else if (normalizedPlayerId) {
        opponentScore += score
      }
    }
  }

  logger?.info(
    `Zones score calculation: ourScore=${ourScore}, opponentScore=${opponentScore}`
  )
  return { ourScore, opponentScore }
}

export const calculateWarScores = (
  logs: GuildWarActivityLog[],
  ourTeamIndex: number,
  ourPlayerIds: Set<string>,
  logger?: ParserLogger
): { ourScore: number; opponentScore: number } => {
  let ourScore = 0
  let opponentScore = 0

  if (!Array.isArray(logs)) {
    return { ourScore, opponentScore }
  }

  for (const log of logs) {
    if (log?.type === 'battleFinished' && typeof log?.score === 'number') {
      const attackerUserId = log?.attacker?.userId ?? log?.userId
      const teamIndex = log?.teamIndex

      if (typeof teamIndex === 'number') {
        if (teamIndex === ourTeamIndex) {
          ourScore += log.score
        } else {
          opponentScore += log.score
        }
      } else if (
        attackerUserId &&
        ourPlayerIds.has(normalizePlayerId(attackerUserId))
      ) {
        ourScore += log.score
      } else if (attackerUserId) {
        opponentScore += log.score
      }
    }
  }

  logger?.info(
    `Score calculation: ourScore=${ourScore}, opponentScore=${opponentScore} from ${logs.filter((l) => l?.type === 'battleFinished').length} battles`
  )

  return { ourScore, opponentScore }
}

export const extractLogTimestamps = (
  logs: GuildWarActivityLog[]
): { start?: string; end?: string } => {
  if (!Array.isArray(logs)) {
    return {}
  }
  let min: number | null = null
  let max: number | null = null

  for (const log of logs) {
    if (typeof log?.createdOn === 'number') {
      if (min === null || log.createdOn < min) {
        min = log.createdOn
      }
      if (max === null || log.createdOn > max) {
        max = log.createdOn
      }
    }
  }

  return {
    start: min ? new Date(min).toISOString() : undefined,
    end: max ? new Date(max).toISOString() : undefined
  }
}

export function summarizeWarActivity(
  logs: GuildWarActivityLog[],
  zones: LokiZoneData[],
  ids: Set<string>,
  team: number,
  layout: boolean,
  logger?: ParserLogger,
  warmSolver?: () => Promise<boolean>
) {
  // Fully indexed battles rarely repay packing. Sample the first battle only.
  const first =
    logs.length >= 1024 && logs.length <= 100_000
      ? logs.find((log) => log?.type === 'battleFinished')
      : undefined
  const eligible = first && (team <= 0 || typeof first.teamIndex !== 'number')
  const batch = eligible ? plannerBatch('war_activity') : null
  if (eligible && !batch) void warmSolver?.()
  if (batch) {
    const result = packActivity(batch, logs, ids, team, layout)
    if (result) {
      const activityScores = { ourScore: result[0]!, opponentScore: result[1]! }
      const zoneScores = { ourScore: result[2]!, opponentScore: result[3]! }
      const timestamps = {
        start: result[5] ? new Date(result[5]).toISOString() : undefined,
        end: result[6] ? new Date(result[6]).toISOString() : undefined
      }
      logger?.info(
        `Score calculation: ourScore=${result[0]}, opponentScore=${result[1]} from ${result[4]} battles`
      )
      logger?.info(
        `Zones score calculation: ourScore=${result[2]}, opponentScore=${result[3]}`
      )
      return {
        timestamps,
        activityScores,
        zoneScores,
        battlefieldLevel: Number.isNaN(result[7]) ? undefined : result[7]
      }
    }
  }
  return {
    timestamps: extractLogTimestamps(logs),
    activityScores: calculateWarScores(logs, team, ids, logger),
    zoneScores: calculateScoresFromZones(zones, ids, team, logger),
    battlefieldLevel: extractBattlefieldLevelFromActivityLogs(logs)
  }
}

function packActivity(
  batch: (rows: Float64Array, team: number) => Float64Array,
  logs: GuildWarActivityLog[],
  ids: Set<string>,
  team: number,
  layout: boolean
) {
  const rows = new Float64Array(logs.length * 4)
  const known = Number.isInteger(team) && team > 0
  const sides = new Map<string, number>()
  function side(id: string) {
    const cached = sides.get(id)
    if (cached !== undefined) return cached
    const value = ids.has(normalizePlayerId(id)) ? 1 : 2
    sides.set(id, value)
    return value
  }
  let battles = 0
  for (let i = 0; i < logs.length; i++) {
    const log = logs[i]
    const at = i * 4
    const time = log?.createdOn
    if (typeof time === 'number' && !Number.isFinite(time)) return null
    rows[at] = typeof time === 'number' ? time : NaN
    if (log?.type === 'battlefieldSelected') {
      const level = (log as { battlefieldLevel?: unknown }).battlefieldLevel
      if (typeof level === 'number') {
        rows[at + 1] = level
        rows[at + 3] = 1
      }
    } else if (log?.type === 'battleFinished') {
      battles++
      // Safe bounded integers make log-order sums identical to zone-order sums.
      const score = log.score ?? 0
      if (
        !Number.isInteger(score) ||
        Math.abs(score) > 0xffffffff ||
        Number.isNaN(log.teamIndex)
      )
        return null
      const indexed = typeof log.teamIndex === 'number'
      const attacker = log.attacker?.userId ?? log.userId
      const player = log.userId ?? log.attacker?.userId ?? 'unknown'
      if (
        typeof player !== 'string' ||
        (attacker && typeof attacker !== 'string')
      )
        return null
      const activity = !indexed && attacker ? side(attacker) : 0
      // Grid snapshots omit attempts without a zone. A known team overrides even a blank player.
      const zone =
        layout && !log.zone
          ? 0
          : known && indexed
            ? 1
            : player.trim()
              ? side(player)
              : 0
      rows[at + 1] = score
      rows[at + 2] = log.teamIndex != null && indexed ? log.teamIndex : NaN
      rows[at + 3] = 2 + activity + 3 * zone
    }
  }
  try {
    const result = batch(rows, team)
    if (
      !(result instanceof Float64Array) ||
      result.length !== 8 ||
      result[4] !== battles ||
      !result.subarray(0, 4).every(Number.isSafeInteger) ||
      !Number.isFinite(result[5]) ||
      !Number.isFinite(result[6]) ||
      result[5]! > result[6]! ||
      Math.abs(result[5]!) > 8.64e15 ||
      Math.abs(result[6]!) > 8.64e15 ||
      (!Number.isFinite(result[7]) && !Number.isNaN(result[7]))
    )
      return null
    return result
  } catch {
    return null
  }
}

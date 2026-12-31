import { normalizeSeason } from './resolve'
import type { SeasonalHubReplayRow } from './types'

export const replayBatchMinimum = 128

export type ReplayBatch = (rows: Float64Array, benchmark: number) => Uint32Array

type Candidate = { row: SeasonalHubReplayRow; created?: number }

function timestamp(candidate: Candidate) {
  if (candidate.created === undefined) {
    const value = candidate.row.created_at
    candidate.created = value ? Date.parse(value) || 0 : 0
  }
  return candidate.created
}

function bonus(row: SeasonalHubReplayRow, season: number, pin: string | null) {
  return (
    (pin && row.id === pin ? 10_000_000_000 : 0) +
    (row.is_featured ? 1_000_000_000 : 0) +
    (normalizeSeason(row.season) === season ? 100_000_000 : 0)
  )
}

const hasTeam = (row: SeasonalHubReplayRow) =>
  Array.isArray(row.units) && row.units.some(Boolean)

function batchRanking(
  batch: ReplayBatch,
  matches: Candidate[],
  season: number,
  pin: string | null,
  benchmark: number | null
) {
  const input = new Float64Array(matches.length * 4)
  for (const [i, candidate] of matches.entries()) {
    const { row } = candidate
    if (row.damage != null && !Number.isFinite(row.damage)) return null
    input[4 * i] = bonus(row, season, pin)
    input[4 * i + 1] = row.damage ?? NaN
    input[4 * i + 2] = timestamp(candidate)
    input[4 * i + 3] = Number(hasTeam(row))
  }
  try {
    const result = batch(input, benchmark ?? NaN)
    if (!(result instanceof Uint32Array) || result.length !== 8) return null
    const above = result[7]
    if (
      above === undefined ||
      above > (benchmark == null ? 0 : matches.length) ||
      new Set(result.subarray(0, 5)).size !== 5
    )
      return null
    const rows: SeasonalHubReplayRow[] = []
    for (const index of result.subarray(0, 7)) {
      const row = matches[index]?.row
      if (!row) return null
      rows.push(row)
    }
    return {
      top: rows.slice(0, 5),
      topReplay: rows[5],
      highestDamageVideo: rows[6],
      replaysAboveMetaAtlasBenchmark: above
    }
  } catch {
    return null
  }
}

export function rankReplays(
  matches: Candidate[],
  season: number,
  pin: string | null,
  benchmark: number | null,
  batch?: ReplayBatch | null
) {
  if (matches.length <= 1) {
    const row = matches[0]?.row
    return {
      top: row ? [row] : [],
      topReplay: row,
      highestDamageVideo: row,
      replaysAboveMetaAtlasBenchmark: Number(
        benchmark != null && row?.damage != null && row.damage > benchmark
      )
    }
  }
  if (batch && matches.length >= replayBatchMinimum && matches.length <= 2500) {
    const result = batchRanking(batch, matches, season, pin, benchmark)
    if (result) return result
  }
  // Keep the stable JS ordering for incomplete rows and older bundles.
  const ranked = matches
    .map((candidate) => {
      const { row } = candidate
      const damage = typeof row.damage === 'number' ? row.damage : 0
      return {
        row,
        score:
          bonus(row, season, pin) +
          damage +
          timestamp(candidate) / 100_000_000_000
      }
    })
    .sort((a, b) => b.score - a.score)
  let highestDamageVideo: SeasonalHubReplayRow | undefined
  let topReplay: SeasonalHubReplayRow | undefined
  let above = 0
  for (const { row } of ranked) {
    if (!topReplay && hasTeam(row)) topReplay = row
    if (
      !highestDamageVideo ||
      (row.damage ?? -1) > (highestDamageVideo.damage ?? -1)
    )
      highestDamageVideo = row
    if (benchmark != null && row.damage != null && row.damage > benchmark)
      above++
  }
  return {
    top: ranked.slice(0, 5).map((r) => r.row),
    topReplay: topReplay ?? ranked[0]?.row,
    highestDamageVideo,
    replaysAboveMetaAtlasBenchmark: above
  }
}

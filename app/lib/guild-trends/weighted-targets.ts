import {
  hasPerformanceScore,
  playerIdentity
} from '../boss-assignments/performance-leaderboard-aggregate.ts'
import type { TokenPerformanceData } from '../boss-assignments/token-performance-types'

type Batch = (lengths: Uint32Array, rows: Float64Array) => Float64Array

// Guild trends only needs identity and weighted score, including unscored players.
export async function weightedTargets(
  data: TokenPerformanceData,
  load: () => Promise<Batch | null | undefined>
) {
  const players = Object.entries(data).map(([key, bosses]) => ({
    key,
    entries: Object.values(bosses)
  }))
  const size = players.reduce((n, p) => n + p.entries.length, 0)
  if (size < 128 || size > 1_000_000 || players.length > 1_000_000) return
  try {
    const batch = await load()
    if (!batch) return
    const lengths = Uint32Array.from(players, (p) => p.entries.length)
    const rows = new Float64Array(size * 2)
    let cursor = 0
    for (const { entries } of players) {
      for (const entry of entries) {
        if (hasPerformanceScore(entry)) {
          rows[cursor] = entry.tokensSpent
          rows[cursor + 1] = entry.score
        }
        cursor += 2
      }
    }
    const values = batch(lengths, rows)
    if (
      !(values instanceof Float64Array) ||
      values.length !== players.length * 2 ||
      !values.every(Number.isFinite)
    )
      return
    for (let i = 0; i < values.length; i += 2) {
      if (values[i]! < 0 || (values[i] === 0 && values[i + 1] !== 0)) return
    }
    return players.map(({ key, entries }, i) => ({
      ...playerIdentity(key, entries),
      weightedScore: values[i * 2] === 0 ? null : values[i * 2 + 1]!
    }))
  } catch {
    return undefined
  }
}

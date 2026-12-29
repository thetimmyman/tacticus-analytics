import {
  aggregateByPlayer,
  hasPerformanceScore,
  playerIdentity
} from '../boss-assignments/performance-leaderboard-aggregate.ts'
import type { TokenPerformanceData } from '../boss-assignments/token-performance-types'
import {
  extremeTargetBoss,
  targetBoss,
  type TargetBoss
} from './target-score.ts'

type Batch = (lengths: Uint32Array, rows: Float64Array) => Float64Array
type Member = { displayName: string }
type Extremes = { worst: TargetBoss | null; best: TargetBoss | null }

export async function briefingTargets(
  members: Member[],
  data: TokenPerformanceData,
  load?: () => Promise<Batch | null | undefined>
) {
  const packed =
    members.length && load ? await reduceTargets(data, load) : undefined
  const scores =
    packed?.scores ??
    new Map(
      aggregateByPlayer(data).map((row) => [row.playerName, row.weightedScore])
    )
  // The report joins scores by resolved display name but bosses by original key.
  return new Map(
    members.map(({ displayName }) => {
      const entries = data[displayName]
      return [
        displayName,
        {
          targetScore: scores.get(displayName) ?? null,
          ...(packed?.bosses.get(displayName) ?? {
            worst: extremeTargetBoss(entries, 'worst'),
            best: extremeTargetBoss(entries, 'best')
          })
        }
      ] as const
    })
  )
}

async function reduceTargets(
  data: TokenPerformanceData,
  load: () => Promise<Batch | null | undefined>
) {
  const players = Object.entries(data).map(([key, entries]) => ({
    key,
    entries,
    keys: Object.keys(entries)
  }))
  const size = players.reduce((n, p) => n + p.keys.length, 0)
  if (size < 512 || size > 1_000_000 || players.length > 1_000_000) return
  try {
    const batch = await load()
    if (!batch) return
    const lengths = Uint32Array.from(players, (p) => p.keys.length)
    const rows = new Float64Array(size * 2)
    const names: string[] = []
    let offset = 0
    for (const { key, entries } of players) {
      const values = Object.values(entries)
      names.push(playerIdentity(key, values).playerName)
      for (const entry of values) {
        if (entry.score != null && !Number.isFinite(entry.score)) return
        rows[offset++] = hasPerformanceScore(entry) ? entry.tokensSpent : 0
        rows[offset++] = entry.score ?? NaN
      }
    }
    const result = batch(lengths, rows)
    if (
      !(result instanceof Float64Array) ||
      result.length !== players.length * 4
    )
      return
    const scores = new Map<string, number | null>()
    const bosses = new Map<string, Extremes>()
    for (const [i, { key, entries, keys }] of players.entries()) {
      const weight = result[i * 4]!,
        score = result[i * 4 + 1]!
      const low = result[i * 4 + 2]!,
        high = result[i * 4 + 3]!
      if (
        !Number.isFinite(weight) ||
        weight < 0 ||
        !Number.isFinite(score) ||
        (weight === 0 && score !== 0)
      )
        return
      scores.set(names[i]!, weight ? score : null)
      if (low === -1 && high === -1 && !weight) {
        bosses.set(key, { worst: null, best: null })
        continue
      }
      const a = keys[low],
        b = keys[high]
      if (a === undefined || b === undefined) return
      const worst = targetBoss(a, entries[a]!),
        best = targetBoss(b, entries[b]!)
      if (!worst || !best || worst.score > best.score) return
      bosses.set(key, { worst, best })
    }
    return { scores, bosses }
  } catch {
    return undefined
  }
}

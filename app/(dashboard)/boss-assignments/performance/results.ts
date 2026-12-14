import {
  aggregateByPlayer,
  summarizeGuild,
  type PlayerAggregateRow
} from '@/app/lib/boss-assignments/performance-leaderboard-aggregate'
import type { TokenPerformanceData } from '@/app/lib/boss-assignments/token-performance-types'
import type { SortDirection } from '@tacticus/ui-kit'

export type SortKey = 'name' | 'tokens' | 'bosses' | 'score'
export type ResultsSort = { key: SortKey; direction: SortDirection }
export type Result = PlayerAggregateRow & {
  id: string
  rank: number | null
  label: string
}

export function scoreText(value: number | null) {
  if (value == null) return '—'
  const rounded = value.toFixed(2)
  // Never make a near miss look like it met the target, or like a measured zero.
  if (rounded === '1.00' && value !== 1)
    return (value < 1 ? '<' : '>') + rounded
  if (rounded === '0.00' && value > 0) return '<0.01'
  return rounded
}

export function prepareResults(
  data: TokenPerformanceData,
  labelFor: (name: string) => string
) {
  const raw = aggregateByPlayer(data)
  const scores = raw
    .flatMap((r) => (r.weightedScore == null ? [] : [r.weightedScore]))
    .sort((a, b) => b - a)
  const ranks = new Map<number, number>()
  scores.forEach((n, i) => {
    if (!ranks.has(n)) ranks.set(n, i + 1)
  })
  const roster: Result[] = raw.map((row) => ({
    ...row,
    id: row.playerKey ?? row.playerName,
    label: labelFor(row.playerName),
    rank:
      row.weightedScore == null ? null : (ranks.get(row.weightedScore) ?? null)
  }))
  return {
    roster,
    summary: summarizeGuild(raw),
    scored: scores.length,
    limit: Math.max(1.5, Math.ceil((scores[0] ?? 0) * 10) / 10)
  }
}

export function resultsFor(
  roster: Result[],
  query: string,
  band: string,
  { key, direction }: ResultsSort
) {
  const term = query.trim().toLowerCase()
  return roster
    .filter((row) => {
      if (
        term &&
        !row.playerName.toLowerCase().includes(term) &&
        !row.label.toLowerCase().includes(term)
      )
        return false
      const score = row.weightedScore
      switch (band) {
        case 'met':
          return score != null && score >= 1
        case 'below':
          return score != null && score < 1
        case 'missing':
          return score == null
        default:
          return true
      }
    })
    .sort((a, b) => {
      const name = a.label.localeCompare(b.label, 'en-US')
      let difference = 0
      if (key === 'score') {
        if (a.weightedScore == null) return b.weightedScore == null ? name : 1
        if (b.weightedScore == null) return -1
        difference = a.weightedScore - b.weightedScore
      } else if (key === 'tokens') difference = a.tokensSpent - b.tokensSpent
      else if (key === 'bosses') difference = a.bossCount - b.bossCount
      else difference = name
      return (direction === 'asc' ? difference : -difference) || name
    })
}

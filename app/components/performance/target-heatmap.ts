import type {
  TokenPerformanceData,
  TokenPerformanceEntry
} from '@/app/lib/boss-assignments/token-performance-types'
import { aggregateByPlayer } from '@/app/lib/boss-assignments/performance-leaderboard-aggregate'
import { getBossDisplayName } from '@/app/lib/resolvers/boss-identity'
import {
  filterTokenPerformanceByLoopRange,
  getTargetLoopList
} from './hooks/player-performance-data/helpers'

export interface HeatRow {
  id: string
  name: string
  score: number | null
  tokens: number
  encounters: number
  change: number | null
  loop: number | null
  entries: Record<string, TokenPerformanceEntry>
  breakdown: HeatRow[]
}

export interface HeatSort {
  key: string
  direction: 'asc' | 'desc'
}

export function scoreLoss(entry: TokenPerformanceEntry | undefined) {
  if (
    entry?.score == null ||
    !Number.isFinite(entry.score) ||
    entry.tokensSpent <= 0
  )
    return null
  return entry.tokensSpent * Math.max(0, 1 - entry.score)
}

// Guild reports use the boss name. Single-boss reports use Main, Prime1 and Prime2.
function column(key: string, encounter: number) {
  const match = /^(.+)_([ML])(\d+)$/.exec(key)
  const raw = match?.[1] ?? key
  const level = match ? String(match[2]) + match[3] : ''
  const prime = /^Prime([12])$/.exec(raw)
  const name = prime ? 'Prime ' + prime[1] : getBossDisplayName(raw)
  const label =
    (level ? level + ' ' : '') +
    name +
    (!prime && encounter > 0 ? ' · Prime ' + encounter : '')
  const order = match
    ? (match[2] === 'M' ? 100 : 0) + Number(match[3])
    : Infinity
  return {
    key,
    name,
    level,
    encounter,
    order,
    label,
    portrait: raw !== 'Main' && !prime ? raw : null
  }
}
export type HeatBoss = ReturnType<typeof column>

function scores(data: TokenPerformanceData, loop: number | null): HeatRow[] {
  return aggregateByPlayer(data).map((player) => {
    const id = player.playerKey ?? player.playerName
    return {
      id,
      name: player.playerName,
      score: player.weightedScore,
      tokens: player.tokensSpent,
      encounters: player.bossCount,
      change: null,
      loop,
      entries: data[id] ?? {},
      breakdown: []
    }
  })
}

function ranks(rows: HeatRow[]) {
  const result = new Map<string, number>()
  const sorted = rows
    .filter((row) => row.score !== null)
    .sort((a, b) => (b.score ?? 0) - (a.score ?? 0))
  let rank = 0
  sorted.forEach((row, i) => {
    if (i === 0 || sorted[i - 1]?.score !== row.score) rank = i + 1
    result.set(row.id, rank)
  })
  return result
}

export function buildHeatmap(data: TokenPerformanceData) {
  const all = new Map<string, HeatBoss>()
  const rows = scores(data, null)
  const byId = new Map(rows.map((row) => [row.id, row]))
  for (const row of rows) {
    for (const [key, entry] of Object.entries(row.entries)) {
      if (!all.has(key)) all.set(key, column(key, entry.encounterId ?? 0))
    }
  }
  const bosses = [...all.values()].sort(
    (a, b) =>
      a.order - b.order ||
      a.encounter - b.encounter ||
      a.name.localeCompare(b.name)
  )
  const loops = getTargetLoopList(data)
  let previous = new Map<string, number>()
  let latest = new Map<string, number>()
  for (const loop of loops) {
    const perLoop = scores(
      filterTokenPerformanceByLoopRange(data, { start: loop, end: loop }),
      loop
    )
    for (const row of perLoop) byId.get(row.id)?.breakdown.push(row)
    previous = latest
    latest = ranks(perLoop)
  }
  // Rank movement always compares the same two guild-wide loops, even while searching.
  for (const row of rows) {
    const was = previous.get(row.id),
      now = latest.get(row.id)
    if (was != null && now != null) row.change = was - now
  }
  return { rows, bosses, loops }
}

function measure(row: HeatRow, key: string, loss: boolean) {
  switch (key) {
    case 'tokens':
      return row.tokens
    case 'encounters':
      return row.encounters
    case 'change':
      return row.change
    case 'score':
      return row.score
    default: {
      const entry = row.entries[key.slice('boss:'.length)]
      return loss ? scoreLoss(entry) : (entry?.score ?? null)
    }
  }
}

export function orderHeatmap(rows: HeatRow[], sort: HeatSort, loss: boolean) {
  const direction = sort.direction === 'asc' ? 1 : -1
  return [...rows].sort((a, b) => {
    const names = a.name.localeCompare(b.name) || a.id.localeCompare(b.id)
    if (sort.key === 'name') return direction * names
    const left = measure(a, sort.key, loss),
      right = measure(b, sort.key, loss)
    if (left === null || right === null)
      return left === right ? names : left === null ? 1 : -1
    return direction * (left - right) || names
  })
}

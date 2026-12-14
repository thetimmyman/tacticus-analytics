import type { PlayerBossStats } from './types'

export type ReportRow = Omit<PlayerBossStats, 'totalDamage' | 'efficiency'> & {
  totalDamage?: number
  hitCount?: number
}
export type Measure = Exclude<keyof ReportRow, 'displayName'>

// Rank the full list before searching or reversing its order. Equal results
// share their place and leave a gap before the next distinct value.
export function rankPlayers(
  players: ReportRow[],
  measure: Measure,
  query: string,
  labelFor: (name: string) => string = (name) => name
) {
  const search = query.trim().toLowerCase()
  const all = players
    .map((player, i) => ({
      ...player,
      id: String(i),
      value: player[measure] ?? 0
    }))
    .sort(
      (a, b) =>
        b.value - a.value || a.displayName.localeCompare(b.displayName, 'en-US')
    )
  const peak = all[0]?.value ?? 0
  let rank = 0
  return all
    .map((row, index) => {
      const same = all[index - 1]?.value === row.value
      if (!same) rank = index + 1
      return {
        ...row,
        rank,
        peak,
        tied: same || all[index + 1]?.value === row.value
      }
    })
    .filter(
      (row) =>
        !search ||
        row.displayName.toLowerCase().includes(search) ||
        labelFor(row.displayName).toLowerCase().includes(search)
    )
}

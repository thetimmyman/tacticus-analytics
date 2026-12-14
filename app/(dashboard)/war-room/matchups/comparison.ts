import {
  cellKey,
  type MatchupGrid
} from '@/app/lib/war/meta-insights/matchup-grid'

export type Pair = { attack: string; defense: string }
export type Size = '6' | '8' | '12' | 'all'
export const EVEN_BAND = 0.05
export function matchupUrl(
  destination: 'teams' | 'grid',
  season?: string | null,
  defense?: string
) {
  const query = new URLSearchParams()
  if (season) query.set('season', season)
  if (destination === 'teams') query.set('view', 'matchups')
  if (defense) query.set('defense', defense)
  return (
    (destination === 'teams' ? '/war-room' : '/war-room/matchups') +
    (query.size ? '?' + query.toString() : '')
  )
}

export function initialSize(full: MatchupGrid, defense?: string): Size {
  return full.defences.findIndex((row) => row.type === defense) >= 8
    ? 'all'
    : '8'
}

export function chooseMatch(
  grid: MatchupGrid,
  picked: Partial<Pair> = {}
): Pair | null {
  const defense =
    grid.defences.find((d) => d.type === picked.defense)?.type ??
    grid.defences[0]?.type
  if (!defense) return null
  // Preserve a deliberately selected gap. Otherwise prefer a reported matchup.
  const attack =
    grid.attacks.find((a) => a.type === picked.attack)?.type ??
    grid.bestAttack.get(defense) ??
    grid.attacks.find((a) => grid.cells.has(cellKey(a.type, defense)))?.type ??
    grid.attacks[0]?.type
  return attack ? { attack, defense } : null
}
export function movePair(
  grid: MatchupGrid,
  current: Pair,
  key: string
): Pair | null {
  const row = grid.attacks.findIndex((a) => a.type === current.attack)
  const col = grid.defences.findIndex((d) => d.type === current.defense)
  const horizontal = (n: number) => ({
    ...current,
    defense: grid.defences[n]?.type ?? current.defense
  })
  const vertical = (n: number) => ({
    ...current,
    attack: grid.attacks[n]?.type ?? current.attack
  })
  switch (key) {
    case 'ArrowUp':
      return vertical(row - 1)
    case 'ArrowDown':
      return vertical(row + 1)
    case 'ArrowLeft':
      return horizontal(col - 1)
    case 'ArrowRight':
      return horizontal(col + 1)
    case 'Home':
      return horizontal(0)
    case 'End':
      return horizontal(grid.defences.length - 1)
    default:
      return null
  }
}
export function matchupTone(rate: number, average: number | null) {
  // Allow for floating-point subtraction exactly at the five-point boundary.
  if (average === null || Math.abs(rate - average) + Number.EPSILON < EVEN_BAND)
    return 'even'
  return rate > average ? 'above' : 'below'
}

export function pointDifference(rate: number, average: number) {
  const points = Math.round((rate - average) * 1000) / 10
  return (points < 0 ? '−' : points > 0 ? '+' : '') + Math.abs(points) + ' pp'
}

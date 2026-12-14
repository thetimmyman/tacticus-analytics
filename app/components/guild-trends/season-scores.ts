import type { PerformanceMode } from '@tacticus/app-core/performance-calculations.types'
import type { PlayerSeasonRankingRow as Player } from '@/app/lib/calculations/experimental/player-season-rankings'
import type { SortDirection } from '@tacticus/ui-kit'
import { signedNumber } from './guild-measures'

export function completedSeasons(
  latest: string,
  length: 5 | 10,
  mode: PerformanceMode
) {
  const count = Math.min(
    mode === 'target-weighted' ? 5 : length,
    Number(latest) - 1
  )
  return Array.from({ length: count }, (_, i) => String(Number(latest) - 1 - i))
}
export function playerLabel(player: Player) {
  return !player.displayName || player.displayName === player.playerId
    ? 'Unknown player'
    : player.displayName
}
export function seasonScores(
  players: Player[],
  by: string,
  direction: SortDirection
) {
  const score = (p: Player) =>
    by === 'average' || by === 'name' ? p.avg : (p.cellsBySeason[by] ?? null)
  const sorted = players
    .map((player) => ({ player, value: score(player) }))
    .sort(
      (a, b) =>
        (b.value ?? -Infinity) - (a.value ?? -Infinity) ||
        playerLabel(a.player).localeCompare(playerLabel(b.player), 'en-US')
    )
  let rank = 0
  const scores = sorted.map(({ player, value }, index) => {
    if (value !== sorted[index - 1]?.value) rank = index + 1
    return { player, value, rank: value == null ? null : rank }
  })
  if (by === 'name')
    return scores.sort(
      (a, b) =>
        (direction === 'asc' ? 1 : -1) *
        playerLabel(a.player).localeCompare(playerLabel(b.player), 'en-US')
    )
  if (direction === 'asc')
    scores.sort((a, b) => (a.value ?? Infinity) - (b.value ?? Infinity))
  return scores
}

export function scoreText(value: number | null | undefined) {
  return value == null ? '—' : signedNumber(value) + '%'
}
export function scoreTint(value: number | null | undefined) {
  if (value == null) return 'transparent'
  if (value === 0) return 'var(--hover-bg)'
  const hue = value > 0 ? '#10b981' : '#f97351'
  const intensity = 8 + Math.min(18, Math.round(Math.abs(value) * 0.45))
  return (
    'color-mix(in srgb, ' +
    hue +
    ' ' +
    intensity +
    '%, var(--dropdown-bg-solid))'
  )
}

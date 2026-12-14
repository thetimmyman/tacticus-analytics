import {
  getRarityConfig,
  type Rarity,
  RARITY_HIERARCHY
} from '@tacticus/app-core/rarity-utils'
import { formatNumber } from '@/app/lib/utils/number-format'
import { cappedAvailable } from '@/app/lib/calculations/token-burn'
import type { PlayerTokens, SortOption, TokensByRarity } from './types'

export const levels = RARITY_HIERARCHY.map((name) => ({
  name,
  key: name.toLowerCase() as keyof TokensByRarity,
  color: getRarityConfig(name).color
}))
export function knownBalance(player: PlayerTokens) {
  return player.tokensAvailable == null ||
    !Number.isFinite(player.tokensAvailable)
    ? null
    : cappedAvailable(player.tokensAvailable)
}
export const labels: Record<SortOption, string> = {
  total: 'Tokens used',
  efficiency: 'Damage / token',
  avgPerLoop: 'Tokens / loop',
  historical: 'Five-season avg.',
  projectedBySeasonEnd: 'Season-end forecast',
  available: 'Available',
  behind: 'Behind pace',
  overcapped: 'Overcapped'
}
export function tokenMetric(player: PlayerTokens, sort: SortOption) {
  switch (sort) {
    case 'available':
      return knownBalance(player)
    case 'avgPerLoop':
      return player.avgTokensPerLoop > 0 ? player.avgTokensPerLoop : null
    case 'efficiency':
      return player.avgTokensPerLoop > 0 ? player.efficiency : null
    case 'historical':
      return player.historicalAvg ?? null
    case 'projectedBySeasonEnd':
      return player.projection?.tokens_at_season_end ?? null
    case 'behind':
      return player.burnedTokensUsage ?? null
    case 'overcapped':
      return player.overcappedTokens ?? null
    case 'total':
      return player.totalTokens
  }
}

export function tokenMetricLabel(value: number | null, key: SortOption) {
  if (value == null || !Number.isFinite(value)) return '—'
  return key === 'historical' || key === 'avgPerLoop'
    ? String(Number(value.toFixed(1)))
    : formatNumber(Math.round(value))
}

export function rankUsage(
  players: PlayerTokens[],
  key: SortOption,
  ascending: boolean
) {
  const direction = ascending ? 1 : -1
  return players
    .map((player) => ({ player, value: tokenMetric(player, key) }))
    .sort((a, b) => {
      const names =
        a.player.displayName.localeCompare(b.player.displayName) ||
        a.player.userId.localeCompare(b.player.userId)
      if (a.value == null || b.value == null)
        return a.value === b.value ? names : a.value == null ? 1 : -1
      const regen =
        key === 'projectedBySeasonEnd'
          ? (a.player.projection?.tokens_will_regen ?? 0) -
            (b.player.projection?.tokens_will_regen ?? 0)
          : 0
      return direction * (a.value - b.value || regen) || names
    })
    .map((row, index) => ({ ...row, rank: index + 1 }))
}

export function scopeLabel(rarities: Rarity[]) {
  if (!rarities.length || rarities.length === levels.length)
    return 'All rarities'
  return rarities.join(' · ')
}

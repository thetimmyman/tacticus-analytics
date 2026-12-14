import { getBossDisplayName } from '@/app/lib/resolvers/boss-identity'
import type { TokenPerformanceEntry } from '@/app/lib/boss-assignments/token-performance-types'

export const targetSources: Record<TokenPerformanceEntry['tier'], string> = {
  officer_target: 'Officer target',
  per_boss: 'Boss history',
  rarity_set_guild: 'Guild average at this level',
  rarity_set_cluster: 'Cluster average at this level',
  rarity_set_global: 'Global average at this level',
  skipped: 'Skipped encounter',
  insufficient: 'No reliable target'
}

// Guild reports use the boss name. Single-boss reports use Main, Prime1 and Prime2.
export function targetEncounter(key: string, encounter: number) {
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

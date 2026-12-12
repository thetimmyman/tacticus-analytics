import { getBossLevelFromSetAndRarity } from '@/app/lib/catalogs/rarity-set'
import { formatEncounterLabel } from '@/app/lib/format/encounter-label'
import { getBossDisplayName } from '@/app/lib/resolvers/boss-identity'
import type { PlayerBossPerformanceRow } from '@/app/lib/calculations/experimental/player-boss-performance'

// Prime rows include a rarity suffix and the legacy usage label always
// assumes Legendary. The report uses the actual zero-based raid set.
export function displayEncounter(row: PlayerBossPerformanceRow) {
  const prime = row.encounterId ?? 0
  const level =
    row.rarity && row.set != null
      ? getBossLevelFromSetAndRarity(row.set, row.rarity)
      : ''
  const portrait = row.boss_name.replace(/_(Legendary|Mythic)$/i, '')
  const name = prime ? portrait : getBossDisplayName(portrait)
  return {
    ...row,
    boss_name: name,
    portrait,
    encounterLabel: [level, formatEncounterLabel(prime, 'plain')]
      .filter(Boolean)
      .join(' · '),
    overallTokenUsage: prime
      ? 'Primes'
      : [level, name].filter(Boolean).join(' ')
  }
}

import type {
  BossData,
  BossRecommendation
} from '@/app/(dashboard)/meta-atlas/types'
import { rankLineups, type EvidenceRow } from '@/app/lib/meta/lineup-evidence'
import { atlasRow } from './atlas-rows'

/** One fight as the batch route sends it, ranked by the real engine. */
export function atlasFight(
  rows: (Partial<EvidenceRow> & { team_hash: string })[],
  overrides: Partial<BossData> = {}
): BossData {
  const { lineups, ...summary } = rankLineups(
    rows.map((row) => atlasRow(row) as EvidenceRow)
  )
  const fight = {
    boss_type: 'Magnus',
    boss_name: 'Magnus',
    rarity_set: 'M3',
    encounter_index: 0,
    ...overrides
  }
  const recommendations: BossRecommendation[] = lineups.map((lineup) => ({
    ...lineup,
    boss_type: fight.boss_type,
    rarity_set: fight.rarity_set,
    encounter_index: fight.encounter_index,
    sub_boss_name: null,
    season: 'S1'
  }))
  return {
    boss_lookup_name: fight.boss_type,
    recommendations,
    fight: {
      ...summary,
      map: 'GB_Magnus_04',
      seasons: ['S1'],
      lineup_count: lineups.length,
      even_count: lineups.filter((row) => row.evidence.standing === 'even')
        .length
    },
    loading: false,
    error: null,
    ...fight
  }
}

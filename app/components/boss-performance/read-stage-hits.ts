import { completeRows } from '@/app/lib/analytics/complete-rows'
import type { BossPerformanceParams } from './types'
import type { ReportHit } from './report-laps'

// Match the overview using the recorded stage. Display labels and raw
// encounter names are different fields and can vary within a season.
export async function readStageHits({
  selectedGuild,
  selectedSeason,
  rarity,
  set,
  clusterCode
}: Pick<
  BossPerformanceParams,
  'selectedGuild' | 'selectedSeason' | 'rarity' | 'set' | 'clusterCode'
>) {
  const { dbClient } = await import('@/app/lib/db/client')
  const client = dbClient()
  return completeRows<ReportHit & { id: number }>(
    (from, to) => {
      let query = client
        .from('EOT_GR_data')
        .select(
          'id,displayName,Name,damageDealt,encounterId,loopIndex,remainingHp,maxHp,timestamp,startedOn,completedOn',
          { count: 'exact' }
        )
        .eq('Guild', selectedGuild)
        .eq('Season', selectedSeason)
        .eq('rarity', rarity)
        .eq('set', set)
        .eq('damageType', 'Battle')
      if (clusterCode) query = query.eq('cluster_code', clusterCode)
      return query.order('id').range(from, to)
    },
    (row) => row.id
  )
}

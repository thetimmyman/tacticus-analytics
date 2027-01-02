import { getPlaybookId } from '@/app/lib/boss-playbooks/playbook-id'
import { getBossDisplayName } from '@/app/lib/resolvers/boss-identity'
import type { BossData, BossRecommendation } from '../types'

/** Lineups used by fewer players than this get a visible warning. */
export const SMALL_SAMPLE_PLAYERS = 20

/** One sentence that answers "which lineup should I bring?". */
export function fightVerdict(fight: BossData): {
  headline: string
  detail: string
} {
  const ranked = fight.recommendations.filter(
    (rec) => rec.evidence.standing !== 'few'
  )
  const others =
    fight.fight?.even_count ??
    ranked.filter((rec) => rec.evidence.standing === 'even').length
  const total = fight.fight?.lineup_count ?? fight.recommendations.length
  if (!ranked.length && total <= fight.recommendations.length)
    return {
      headline: 'Too early to call',
      detail: 'Every lineup here has under 10 players.'
    }
  if (others > 0)
    return {
      headline: 'No clear winner',
      detail: `${others} other${others === 1 ? '' : 's'} may do just as well as the top lineup.`
    }
  if (ranked.length === 1 && ranked[0]?.evidence.standing === 'best')
    return {
      headline: 'One lineup to go on',
      detail: 'No other has enough players to compare yet.'
    }
  return {
    headline: 'Clear winner',
    detail: 'The top lineup beats every other we can compare.'
  }
}

export function mapLabel(map: string | null | undefined) {
  const number = map?.match(/(\d+)$/)?.[1]
  return number ? `Map ${number}` : null
}

export function seasonsLabel(seasons: string[] | undefined) {
  if (!seasons?.length) return null
  return seasons.length === 1
    ? `Season ${seasons[0]}`
    : `Seasons ${[...seasons].reverse().join(', ')}`
}

/** The replay catalog and the playbooks both use the playbook's boss id. */
export function fightLinks(fight: BossData) {
  const id = getPlaybookId(getBossDisplayName(fight.boss_type))
  if (!id) return null
  const query = new URLSearchParams({ boss: id, difficulty: fight.rarity_set })
  if (fight.fight?.map) query.set('board', fight.fight.map)
  return {
    // Shared recordings only cover the main boss.
    replays: fight.encounter_index === 0 ? `/replays?${query}` : null,
    playbook: `/boss-playbooks/${id}`
  }
}

/** One damage axis for a fight, so ranges can be compared by eye. */
export function damageAxis(recs: BossRecommendation[]) {
  const ranked = recs.filter((rec) => rec.evidence.low && rec.evidence.high)
  if (!ranked.length) return null
  const low = Math.min(...ranked.map((rec) => rec.evidence.low!))
  const high = Math.max(...ranked.map((rec) => rec.evidence.high!))
  const pad = (high - low) * 0.04 || high * 0.05
  const from = low - pad
  const span = high + pad - from
  return (damage: number) => (100 * (damage - from)) / span
}

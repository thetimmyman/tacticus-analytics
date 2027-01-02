import { getPlaybookId } from '@/app/lib/boss-playbooks/playbook-id'
import { getBossDisplayName } from '@/app/lib/resolvers/boss-identity'
import type { BossData } from '../types'

/** Lineups used by fewer players than this get a visible warning. */
export const SMALL_SAMPLE_PLAYERS = 20

/** What to do first, then why: answers "which lineup should I bring?". */
export function fightVerdict(fight: BossData): {
  headline: string
  detail: string
  /** Lineups that may do just as well as the top one. */
  others: number
} {
  const top = fight.recommendations[0]?.evidence
  const count = (standing: string) =>
    fight.recommendations.filter((rec) => rec.evidence.standing === standing)
      .length
  const others = fight.fight?.even_count ?? count('even')
  const ranked =
    fight.fight?.ranked_count ?? fight.recommendations.length - count('few')
  if (!ranked)
    return {
      headline: 'Too early to call',
      detail: 'Every lineup here has under 10 players.',
      others: 0
    }
  // Filters can hide the best lineup, or the ones that match it.
  if (top?.standing === 'few')
    return {
      headline: 'Not ranked',
      detail: 'Under 10 players used these. Another team ranks higher here.',
      others: 0
    }
  if (top?.standing === 'behind')
    return {
      headline: 'Another team does better here',
      detail: `The best of these is ${Math.round((1 - (top.share ?? 1)) * 100)}% behind it.`,
      others: 0
    }
  if (others > 0)
    return {
      headline: 'Bring whichever you have built best',
      detail: `${count('even') < others || top?.standing === 'even' ? `${others + 1} lineups` : `These ${others + 1} lineups`} are too close to separate.`,
      others: count('even') - (top?.standing === 'even' ? 1 : 0)
    }
  if (ranked === 1)
    return {
      headline: 'Bring this one',
      detail: 'No other lineup has enough players to compare yet.',
      others: 0
    }
  return {
    headline: 'Bring the top lineup',
    detail: 'It beats every other we can compare.',
    others: 0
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

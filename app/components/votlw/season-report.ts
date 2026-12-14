import type { PlayerPoints, SetWinner } from '@tacticus/app-core/votlw.types'
import { getBossDisplayName } from '@/app/lib/resolvers/boss-identity'

export type SeasonContext = { guild?: string; season?: string }
export type RankedPlayer = { player: PlayerPoints; rank: number }

const pointFormat = new Intl.NumberFormat('en-US', { maximumFractionDigits: 1 })
export const pointValue = (points: number) => pointFormat.format(points)
export const pointCount = (points: number) =>
  pointValue(points) + (points === 1 ? ' point' : ' points')
export const tokenRule = (data: {
  applyTokenOffenderFiltering: boolean
  ended: boolean | null
}) =>
  !data.applyTokenOffenderFiltering
    ? 'off'
    : data.ended === null
      ? 'unknown'
      : data.ended
        ? 'active'
        : 'pending'

// The engine has already applied every tiebreak. Only explain a distinction
// that the supplied rows support, and preserve places when filtering.
export function rankedPlayers(
  rows: PlayerPoints[],
  query: string
): RankedPlayer[] {
  const q = query.trim().toLowerCase()
  return rows
    .map((player, i) => ({ player, rank: i + 1 }))
    .filter(({ player }) => player.displayName.toLowerCase().includes(q))
}

export function leadReason(leader: PlayerPoints, next?: PlayerPoints) {
  if (!next) return 'Only player with points'
  const margin = leader.totalPoints - next.totalPoints
  if (margin > 0) return 'Ahead by ' + pointCount(margin)
  if (leader.tokenCount > next.tokenCount)
    return 'Equal points · Higher token count'
  const a = Date.parse(leader.firstTokenTime || ''),
    b = Date.parse(next.firstTokenTime || '')
  if (a < b) return 'Equal points and tokens · Earlier first token'
  if (Number.isFinite(a) && !Number.isFinite(b))
    return 'Equal points and tokens · Only recorded first token'
  return 'Tied on all recorded tiebreaks'
}

export const stageAwards = [
  { key: 'gold', label: 'Gold', points: 3, metric: 'Adjusted average' },
  { key: 'silver', label: 'Silver', points: 2, metric: 'Adjusted average' },
  { key: 'bronze', label: 'Bronze', points: 1, metric: 'Adjusted average' },
  {
    key: 'mostDamage',
    label: 'Most damage',
    points: 1,
    metric: 'Total damage'
  },
  { key: 'biggestHit', label: 'Biggest hit', points: 1, metric: 'Single hit' },
  { key: 'sideBoss1', label: 'Prime 1', points: 2, metric: 'Adjusted average' },
  { key: 'sideBoss2', label: 'Prime 2', points: 2, metric: 'Adjusted average' }
] as const
export type StageAward = (typeof stageAwards)[number]

export function visibleStages(rows: SetWinner[], query: string) {
  const q = query.trim().toLowerCase()
  return rows
    .filter((row) => stageAwards.some(({ key }) => !!row[key]))
    .filter(
      (row) =>
        !q ||
        [
          row.levelString,
          row.rarity,
          row.bossName,
          getBossDisplayName(row.bossName),
          ...stageAwards.map(({ key }) => row[key])
        ].some((label) => label?.toLowerCase().includes(q))
    )
    .sort((a, b) =>
      a.rarity === b.rarity ? b.set - a.set : a.rarity === 'Mythic' ? -1 : 1
    )
}

export function awardTime(value?: string) {
  if (!value || !Number.isFinite(Date.parse(value))) return null
  return (
    new Intl.DateTimeFormat('en-US', {
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
      second: '2-digit',
      hourCycle: 'h23',
      timeZone: 'UTC'
    }).format(new Date(value)) + ' UTC'
  )
}

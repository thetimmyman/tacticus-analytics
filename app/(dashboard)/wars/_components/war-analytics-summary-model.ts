import type {
  PlayerActivity,
  PlayerAgg,
  RangeOption,
  WarRow
} from './war-analytics-types'
import type { BattleMetrics } from './war-metrics'

export const MIN_ATTEMPTS_FOR_WIN_RATE = 5

function leaders(
  players: PlayerAgg[],
  value: (player: PlayerAgg) => number | null
) {
  const eligible = players.filter((p) => value(p) != null)
  const best = Math.max(...eligible.map((p) => value(p)!))
  return eligible.filter((p) => value(p) === best)
}
const ratio = (count: number, total: number) =>
  total ? (100 * count) / total : null

export function buildWarAnalyticsSummary({
  wars,
  players,
  playerActivity,
  offenseAttempts,
  offenseWins,
  defenseAttempts,
  defenseHolds
}: BattleMetrics & { wars: WarRow[] }) {
  const wins = wars.filter((w) => w.war_result === 'win').length
  const losses = wars.filter((w) => w.war_result === 'loss').length
  const draws = wars.filter((w) => w.war_result === 'draw').length
  const decided = wins + losses + draws
  const paired = wars.flatMap((w) =>
    w.guild_score != null &&
    w.opponent_score != null &&
    (w.war_result === 'win' ||
      w.war_result === 'loss' ||
      w.war_result === 'draw')
      ? [{ us: w.guild_score, them: w.opponent_score }]
      : []
  )
  const scored = paired.length
  const us = paired.reduce((sum, w) => sum + w.us, 0)
  const them = paired.reduce((sum, w) => sum + w.them, 0)
  const rates = playerActivity.flatMap((p) =>
    p.participationRate == null ? [] : [p.participationRate]
  )
  return {
    totalWars: wars.length,
    decided,
    wins,
    losses,
    draws,
    winRate: ratio(wins, decided),
    scored,
    avgGuildScore: scored ? us / scored : null,
    avgOpponentScore: scored ? them / scored : null,
    avgScoreDiff: scored ? (us - them) / scored : null,
    offenseAttempts,
    offenseWinRate: ratio(offenseWins, offenseAttempts),
    defenseAttempts,
    defenseHoldRate: ratio(defenseHolds, defenseAttempts),
    topScorers: leaders(players, (p) => p.score),
    mostActive: leaders(players, (p) => p.attempts),
    bestWinRates: leaders(players, (p) =>
      p.attempts >= MIN_ATTEMPTS_FOR_WIN_RATE ? p.winRate : null
    ),
    avgParticipation: rates.length
      ? rates.reduce((a, b) => a + b, 0) / rates.length
      : null,
    tracked: rates.length,
    inactivePlayers: playerActivity.filter(
      (p) => p.participationRate != null && p.participationRate < 50
    ),
    highlyInactive: playerActivity.filter((p) => p.warsInactive >= 3)
  }
}
export type WarSummary = ReturnType<typeof buildWarAnalyticsSummary>
export function rangeLabel(range: RangeOption) {
  return range.startsWith('season:')
    ? 'Season ' + range.slice(7)
    : range === 'all'
      ? 'All wars'
      : 'Last ' + range + ' wars'
}
export function generateParticipationSummary(
  playerActivity: PlayerActivity[],
  range: RangeOption,
  totalWars: number,
  avgParticipation: number | null,
  labelFor: (name: string | null | undefined) => string
): string {
  const absent = playerActivity.filter((p) => p.warsInactive >= 3)
  const full = playerActivity.filter((p) => p.participationRate === 100).length
  const total = playerActivity.reduce((sum, p) => sum + p.attempts, 0)
  const points = playerActivity.flatMap((p) =>
    p.score == null ? [] : [p.score]
  )
  const number = (value: number | null) =>
    value == null ? '—' : String(Math.round(value))
  const rate = (value: number | null) =>
    value == null ? '—' : number(value) + '%'
  const lines = [
    '**Guild War participation**',
    rangeLabel(range) +
      ' · ' +
      totalWars +
      (totalWars === 1 ? ' completed war' : ' completed wars'),
    'Current roster · ' +
      total +
      ' attacks · ' +
      number(points.length ? points.reduce((a, b) => a + b, 0) : null) +
      ' recorded points',
    'Average participation ' +
      rate(avgParticipation) +
      ' · ' +
      full +
      ' with full participation',
    'Participation starts at each player’s first recorded attack in this range.'
  ]
  if (absent.length) {
    lines.push('', '**Missed 3 or more wars**')
    for (const p of absent)
      lines.push('• ' + labelFor(p.player) + ' · ' + p.warsInactive + ' missed')
  }
  lines.push('', '**All current members**')
  for (const p of playerActivity) {
    const name = '• ' + labelFor(p.player)
    if (p.participationRate == null) {
      lines.push(name + ' · no recorded attacks')
      continue
    }
    lines.push(
      [
        name,
        p.warsParticipated +
          '/' +
          p.totalWars +
          ' wars (' +
          rate(p.participationRate) +
          ')',
        p.attempts + (p.attempts === 1 ? ' attack' : ' attacks'),
        rate(p.winRate) + ' won',
        number(p.avgScore) + ' avg points'
      ].join(' · ')
    )
  }
  return lines.join('\n')
}

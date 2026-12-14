import { describe, it, expect } from 'vitest'
import {
  buildWarPointsScore,
  type AttemptRow
} from '@/app/(dashboard)/wars/_components/_hooks/useWarAnalyticsData'
import {
  buildWarAnalyticsSummary,
  generateParticipationSummary
} from '@/app/(dashboard)/wars/_components/war-analytics-summary-model'
import type { WarRow } from '@/app/(dashboard)/wars/_components/war-analytics-types'
import { measureBattles } from '@/app/(dashboard)/wars/_components/war-metrics'
import { scoreline } from '@/app/(dashboard)/wars/_components/metric-values'

const war = (
  id: string,
  result: string | null,
  home: number | null,
  away: number | null
): WarRow => ({
  war_id: id,
  war_result: result,
  guild_score: home,
  opponent_score: away,
  opponent_guild_name: 'Example',
  war_season: 17,
  war_start_date: null,
  war_end_date: null,
  battlefield_level: 4
})
const wars = [
  war('w4', 'win', 800, 50),
  war('w3', 'draw', 0, 0),
  war('w2', 'loss', null, 1300),
  war('w1', null, 5090, 5500)
]
const members = [
  { playerId: 'a', label: 'Example One' },
  { playerId: 'b', label: 'Example Two' }
]
function battle(overrides: Partial<AttemptRow> = {}): AttemptRow {
  return {
    war_id: 'w4',
    player_id: 'a',
    player_name: 'Example',
    is_guild_member: true,
    zone_id: 'area',
    damage_dealt: null,
    score_earned: 0,
    attempt_status: 'completed',
    attempt_result: 'win',
    attacker_units_lost: 0,
    attempt_end_time: null,
    ...overrides
  }
}
describe('Guild Metrics', () => {
  it('labels one-sided scores and keeps zero distinguishable from missing values', () => {
    expect(scoreline(war('a', null, null, null))).toBe('No scores')
    expect(scoreline(war('b', null, 0, null))).toBe('Guild 0')
    expect(scoreline(war('c', null, null, 1100))).toBe('Rival 1,100')
    expect(scoreline(war('d', 'draw', 0, 0))).toBe('0 – 0')
  })
  it('keeps unknown results out of the win rate and uses the same paired scores for all margins', () => {
    const stats = buildWarAnalyticsSummary({
      wars,
      ...measureBattles(wars, [], members)
    })
    expect(stats).toMatchObject({
      wins: 1,
      losses: 1,
      draws: 1,
      decided: 3,
      scored: 2,
      avgGuildScore: 400,
      avgOpponentScore: 25,
      avgScoreDiff: 375
    })
    expect(stats.winRate).toBeCloseTo(100 / 3)
    const legacy = [wars[3]!]
    expect(
      buildWarAnalyticsSummary({
        wars: legacy,
        ...measureBattles(legacy, [], members)
      })
    ).toMatchObject({ winRate: null, avgGuildScore: null, avgScoreDiff: null })
  })
  it('uses only wars since first activity and never reports an unseen player as fully active', () => {
    const attacks = [battle({ war_id: 'w2' })]
    const metrics = measureBattles(wars, attacks, members)
    const summary = buildWarAnalyticsSummary({ wars, ...metrics })
    expect(
      metrics.playerActivity.find((row) => row.playerId === 'a')
    ).toMatchObject({ warsParticipated: 1, totalWars: 3, warsInactive: 2 })
    expect(
      metrics.playerActivity.find((row) => row.playerId === 'b')
    ).toMatchObject({ totalWars: 0, participationRate: null })
    expect(summary.avgParticipation).toBeCloseTo(100 / 3)
    expect(summary.inactivePlayers).toHaveLength(1)
    const copied = generateParticipationSummary(
      metrics.playerActivity,
      '6',
      4,
      summary.avgParticipation,
      (n) => n ?? ''
    )
    expect(copied).toContain('Example Two')
    expect(copied).toMatch(/no recorded attacks/i)
    expect(copied).toContain('0 with full participation')
    expect(copied).not.toMatch(/Example Two[^\n]*100%/)
  })
  it('distinguishes missing scores from zero and counts older opponent attacks only on defense', () => {
    const attacks = [
      battle({ score_earned: null }),
      battle({ score_earned: 0 }),
      battle({
        is_guild_member: null,
        attempt_result: 'loss',
        score_earned: 100
      })
    ]
    const stats = measureBattles(wars, attacks, members)
    expect(stats.players[0]).toMatchObject({ score: 0, scored: 1, avgScore: 0 })
    expect(
      measureBattles(wars, [attacks[0]!], members).players[0]?.score
    ).toBeNull()
    expect(stats).toMatchObject({
      offenseAttempts: 2,
      defenseAttempts: 1,
      defenseHolds: 1
    })
    expect(buildWarPointsScore(attacks, members).totalAttempts).toBe(2)
  })
  it('retains all contributors tied on score, activity and qualifying win rate', () => {
    const stats = measureBattles(
      wars,
      members.flatMap((m) =>
        Array.from({ length: 5 }, () =>
          battle({ player_id: m.playerId, score_earned: 100 })
        )
      ),
      members
    )
    const summary = buildWarAnalyticsSummary({ wars, ...stats })
    for (const leaders of [
      summary.topScorers,
      summary.mostActive,
      summary.bestWinRates
    ])
      expect(leaders).toHaveLength(2)
  })
})

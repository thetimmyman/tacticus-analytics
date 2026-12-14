import { describe, expect, it } from 'vitest'
import {
  calculateWarStats,
  knownOpponent,
  scoreMargin,
  warSchedule,
  warHistory,
  type WarMatch
} from '@/app/(dashboard)/wars/_components/war-reports-model'

const match = (patch: Partial<WarMatch> = {}): WarMatch => ({
  id: '1',
  war_id: 'war-1',
  opponent_guild_name: 'Opponent',
  war_status: 'completed',
  guild_score: 100,
  opponent_score: 90,
  war_result: 'win',
  war_start_date: '2026-08-17T00:00:00Z',
  war_end_date: '2026-08-19T12:00:00Z',
  war_season: 4,
  battlefield_level: 1,
  raw_loki_data: { warNumber: 3 },
  ...patch
})

describe('war reports model', () => {
  it('summarizes completed results, streak, form, and score differential', () => {
    const stats = calculateWarStats([
      match({ war_end_date: '2026-08-18T00:00:00Z' }),
      match({ war_end_date: '2026-08-17T00:00:00Z', guild_score: 110 }),
      match({
        war_end_date: '2026-08-16T00:00:00Z',
        war_result: 'loss',
        guild_score: 80,
        opponent_score: 100
      })
    ])

    expect(stats).toMatchObject({
      total_wars: 3,
      wars_won: 2,
      wars_lost: 1,
      current_streak: 2,
      streak_type: 'win',
      recent_form: 'WWL',
      avg_score_differential: 3
    })
  })
})

it('uses recorded outcomes for the record and only paired final scores for the mean', () => {
  const missing = match({
    war_result: null,
    opponent_score: null,
    war_end_date: '2026-08-22T00:00:00Z'
  })
  const records = [
    missing,
    match(),
    match({ war_result: 'loss', guild_score: null }),
    match({ war_result: 'draw', guild_score: 0, opponent_score: 0 })
  ]
  expect(calculateWarStats(records)).toMatchObject({
    total_wars: 4,
    decided: 3,
    scored: 2,
    wars_drawn: 1,
    avg_score_differential: 5,
    current_streak: 0,
    streak_type: null
  })
  expect(calculateWarStats(records).win_rate).toBeCloseTo(100 / 3)
  expect(scoreMargin(missing)).toBeNull()
  expect(scoreMargin(match({ guild_score: 0 }))).toBe(-90)
  expect(calculateWarStats([missing])).toMatchObject({
    win_rate: null,
    avg_score_differential: null
  })
})
it('does not include unresolved opponents or active matches in the archive or the guild record', () => {
  const rows = [
    match({ war_status: 'active' }),
    match({ opponent_guild_name: ' Unknown Opponent ' }),
    match({ opponent_is_unknown: true }),
    match({ opponent_guild_name: '   ' }),
    match()
  ]
  expect(knownOpponent(rows[1]!)).toBe(false)
  expect(warHistory(rows)).toHaveLength(1)
  expect(calculateWarStats(rows).total_wars).toBe(1)
})
it('uses the match clock through preparation and stops the live countdown after the deadline', () => {
  const current = match({ war_status: 'active' })
  expect(
    warSchedule(current, undefined, Date.parse('2026-08-17T10:00:00Z'))?.phase
  ).toBe('prep')
  expect(
    warSchedule(current, undefined, Date.parse('2026-08-19T11:59:59Z'))?.phase
  ).toBe('active')
  expect(
    warSchedule(current, match(), Date.parse('2026-08-19T12:00:00Z'))
  ).toBeNull()
})
it('keeps estimates separate and never infers a live attack from history alone', () => {
  const recent = match()
  expect(
    warSchedule(undefined, recent, Date.parse('2026-08-19T20:00:00Z'))
      ?.isEstimated
  ).toBe(true)
  expect(
    warSchedule(undefined, recent, Date.parse('2026-08-21T20:00:00Z'))
  ).toBeNull()
  expect(warSchedule(undefined, undefined, 0)).toBeNull()
})

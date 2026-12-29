import { expect, it, vi } from 'vitest'
import {
  buildInitialRaidState,
  buildStageTemplates,
  FIXTURE_PROGRESSION,
  MS0
} from '@/app/lib/boss-assignments/season-planner/planner-fixtures'
import { buildDamageModel } from '@/app/lib/boss-assignments/season-planner/damage-model'
import * as sessions from '@/app/lib/boss-assignments/season-planner/sessions'
import {
  createGuildProjector,
  replaceMember
} from '@/app/lib/boss-assignments/season-planner/roster-strategy/project'
import * as strategy from '@/app/lib/boss-assignments/season-planner/roster-strategy-core'

vi.mock('server-only', () => ({}))

it('prepares each distinct player once per season across repeated swaps', () => {
  const contributions = vi.spyOn(strategy, 'summarizeMemberContributions')
  const schedule = vi.spyOn(sessions, 'generateSessions')
  const tokenStateFor = vi.fn(() => ({
    available: 0.25,
    nextRegenAt: MS0 + 43200000
  }))
  const snapshotAt = new Date(MS0).toISOString()
  const seasonEndMs = MS0 + 86400000
  const contexts = ['UTC', 'America/New_York'].map((timeZone, i) => ({
    timeZone,
    season: String(i),
    seasonId: null,
    snapshotAt,
    seasonEndMs,
    seasonEndAt: new Date(seasonEndMs).toISOString(),
    tokenStateFor,
    spent: new Map([['p3', 27.9]]),
    events: new Map(),
    stageTemplates: buildStageTemplates(false),
    raidState: buildInitialRaidState(false),
    progressionConfig: FIXTURE_PROGRESSION,
    damageModel: buildDamageModel(
      [1, 2, 3].map((id) => ({
        playerId: `p${id}`,
        bossName: 'L1_main',
        encounterId: 0,
        rarity: null,
        set: null,
        startedOn: snapshotAt,
        damageDealt: 50 * id
      })),
      { referenceAt: snapshotAt }
    )
  }))
  const options = {
    guildCode: 'A',
    contexts,
    lookbackDays: 30,
    sessionsPerDay: 2
  }
  const member = (id: number) => ({
    playerId: 'p' + id,
    displayName: 'Member ' + id,
    mappingId: id,
    guildCode: id === 3 ? 'B' : 'A',
    role: null
  })
  const roster = [member(1), member(2)]
  const swaps = roster.map((p) => replaceMember(roster, p.playerId, member(3)))
  const projector = createGuildProjector(options)
  const baseline = projector.full(roster)
  const results = [...swaps, ...swaps].map(projector.aggregate)
  expect(contributions).toHaveBeenCalledTimes(1)
  contributions.mockRestore()
  expect(baseline.aggregate.appliedDamage).toBeGreaterThan(0)
  expect(schedule).toHaveBeenCalledTimes(6)
  expect(tokenStateFor).toHaveBeenCalledTimes(6)
  expect(
    baseline.seasons.map((s) => s.summary.tokensRemainingSpendable)
  ).toEqual([5, 5])
  expect(projector.full(roster)).toEqual(baseline)
  schedule.mockRestore()
  for (const [i, members] of swaps.entries()) {
    const fresh = createGuildProjector(options).full(members)
    expect(results[i]).toEqual(fresh.aggregate)
    expect(results[i + 2]).toEqual(fresh.aggregate)
    expect(
      fresh.seasons.map((s) => s.summary.tokensRemainingSpendable)
    ).toEqual([3, 3])
    expect(projector.full(members)).toEqual(fresh)
    expect(fresh.contributions.map((row) => row.playerId)).toContain('p3')
  }
  expect(tokenStateFor).toHaveBeenCalledTimes(14)
})

import { afterEach, describe, expect, it, vi } from 'vitest'
import type { BattleEntry, PlayerPoints } from '@tacticus/app-core/votlw.types'
import { calculateVOTLWPoints } from '@/app/components/votlw/utils/votlwCalculations'
import {
  leadReason,
  pointCount,
  rankedPlayers,
  tokenRule,
  visibleStages
} from '@/app/components/votlw/season-report'
import { fetchVOTLWData } from '@/app/components/votlw/hooks/useVOTLWData'

const { client } = vi.hoisted(() => ({ client: vi.fn() }))
vi.mock('@/app/lib/db/client', () => ({ dbClient: client }))
afterEach(() => vi.clearAllMocks())

const hit: BattleEntry = {
  Guild: 'EXAMPLE',
  Season: '111',
  displayName: 'Alpha',
  Name: 'Forcas',
  damageDealt: 700,
  damageType: 'Battle',
  remainingHp: 13,
  maxHp: 900,
  set: 2,
  tier: 6,
  rarity: 'Mythic',
  encounterId: 0,
  loopIndex: 0,
  startedOn: '2026-01-01T12:10:00Z',
  completedOn: '2026-01-01T12:12:00Z'
}
function setup({
  settingsError = false,
  seasonError = false,
  calendarError = false,
  standingsError = false,
  improvementError = false,
  usageError = false,
  mismatch = false,
  filter = false,
  ended = true
} = {}) {
  const from = vi.fn((name: string) => {
    const result =
      name === 'guild_config'
        ? {
            data: settingsError
              ? null
              : {
                  display_name: 'Example',
                  token_offender_threshold: 4,
                  token_abuser_threshold: 5,
                  apply_token_offender_filtering: filter
                },
            error: settingsError ? {} : null
          }
        : name === 'season_calendar'
          ? {
              data: calendarError
                ? null
                : {
                    ends_at: ended
                      ? '2026-01-11T12:00:00Z'
                      : '2999-01-11T12:00:00Z'
                  },
              error: calendarError ? {} : null
            }
          : {
              data: usageError
                ? null
                : [
                    {
                      display_name: mismatch ? 'Bravo' : 'Alpha',
                      max_possible_tokens: 28,
                      tokens_used: 24
                    }
                  ],
              error: usageError ? {} : null
            }
    return {
      select: vi.fn().mockReturnThis(),
      eq: vi.fn().mockReturnThis(),
      single: async () => result,
      maybeSingle: async () => result,
      ...result
    }
  })
  const rpc = vi.fn(async (name: string) => {
    if (name === 'get_votlw_set_winners')
      return {
        data: [
          {
            rarity: 'Mythic',
            levelString: 'M3',
            set: 2,
            gold: { player: 'Alpha', value: 51000 }
          }
        ],
        error: standingsError ? {} : null
      }
    if (name === 'get_votlw_most_improved_player')
      return {
        data: { player: 'Bravo', improvementPct: 12 },
        error: improvementError ? {} : null
      }
    return {
      data: seasonError ? null : { all_battles: [hit], bomb_data: [] },
      error: seasonError ? {} : null
    }
  })
  client.mockReturnValue({ from, rpc })
  return { rpc, from }
}
describe('Season honors reads', () => {
  it('keeps a valid near miss on the recorded stage and never awards extra points', async () => {
    const { seasonAwards, playerPoints } = await calculateVOTLWPoints(
      [hit],
      [],
      new Set(),
      [],
      'EXAMPLE',
      '111',
      null
    )
    expect(seasonAwards.almostHadHim).toEqual({
      player: 'Alpha',
      hpLeft: 13,
      boss: 'M3',
      enemy: 'Forcas'
    })
    expect(playerPoints).toHaveLength(0)
    const second = await calculateVOTLWPoints(
      [{ ...hit, rarity: 'Legendary', set: 0 }],
      [],
      new Set(),
      [],
      'EXAMPLE',
      '111',
      null
    )
    expect(second.seasonAwards.almostHadHim?.boss).toBe('L1')
  })
  it('shows the guild rule as pending until the official end', async () => {
    setup({ filter: true, ended: false })
    const data = await fetchVOTLWData('EXAMPLE', '111')
    expect(data.playerPoints[0]?.displayName).toBe('Alpha')
    expect(data.guildLabel).toBe('Example')
    expect(tokenRule(data)).toBe('pending')
  })
  it('uses the same eligibility threshold as the score calculation once a season ends', async () => {
    const { rpc } = setup({ filter: true, standingsError: true })
    const data = await fetchVOTLWData('EXAMPLE', '111')
    expect(tokenRule(data)).toBe('active')
    expect(data.playerPoints).toHaveLength(0)
    expect(
      rpc.mock.calls.some(([name]) => name === 'get_votlw_set_winners')
    ).toBe(false)
  })
  it('keeps missed improvement or calendar readings separate from the standings', async () => {
    setup({ improvementError: true, calendarError: true })
    const data = await fetchVOTLWData('EXAMPLE', '111')
    expect(data.improvementUnavailable).toBe(true)
    expect(data.ended).toBeNull()
    expect(data.playerPoints[0]?.totalPoints).toBe(3)
    expect(data.seasonAwards?.mostImproved.player).toBe('')
  })
  it('marks a partial token roll as provisional only when it affects the awards', async () => {
    setup({ filter: true, mismatch: true })
    expect((await fetchVOTLWData('EXAMPLE', '111')).missingUsage).toBe(true)
    setup({ filter: false, mismatch: true })
    expect((await fetchVOTLWData('EXAMPLE', '111')).missingUsage).toBe(false)
  })
  it.each([
    { settingsError: true },
    { seasonError: true },
    { standingsError: true },
    { filter: true, usageError: true }
  ])(
    'does not substitute zeros for a failed required reading %o',
    async (flags) => {
      setup(flags)
      await expect(fetchVOTLWData('EXAMPLE', '111')).rejects.toBeDefined()
    }
  )
})
describe('Season order and score explanations', () => {
  const rank = (name: string, tokens = 10, start = '2026-01-01T00:00:00Z') =>
    ({
      displayName: name,
      tokenCount: tokens,
      firstTokenTime: start,
      totalPoints: 4.5
    }) as PlayerPoints
  it('keeps official places during name filtering and explains equal scores', () => {
    const a = rank('Alpha'),
      b = rank('Bravo', 9),
      c = rank('Charlie', 9, '2026-01-02T00:00:00Z')
    expect(rankedPlayers([a, b, c], ' harl ')).toEqual([{ player: c, rank: 3 }])
    expect(leadReason(a, b)).toMatch(/token count/i)
    expect(leadReason(b, c)).toMatch(/earlier/i)
    expect(leadReason(a, rank('Echo'))).toMatch(/tied/i)
    expect(leadReason({ ...a, totalPoints: 5 }, c)).toContain('0.5')
    expect(pointCount(1)).toBe('1 point')
    expect(pointCount(0.5)).toBe('0.5 points')
  })
  it('keeps awarded stages in difficulty order and searches player as well as target', async () => {
    setup()
    const { setWinners } = await fetchVOTLWData('EXAMPLE', '111')
    const one = {
      ...setWinners[0]!,
      rarity: 'Legendary' as const,
      levelString: 'L4',
      bossName: 'Magnus',
      gold: 'Bravo'
    }
    expect(
      visibleStages([one, ...setWinners], '').map((s) => s.levelString)
    ).toEqual(['M3', 'L4'])
    expect(visibleStages([one, ...setWinners], 'mag')).toEqual([one])
    expect(visibleStages([one, ...setWinners], 'Bravo')).toEqual([one])
  })
})

it('keeps the first and last tied tokens without sorting the season', async () => {
  const rows = Array.from({ length: 128 }, (_, i) => ({
    ...hit,
    displayName: 'Example' + i
  }))
  const sort = vi.spyOn(Array.prototype, 'sort')
  let sorts
  try {
    const result = await calculateVOTLWPoints(
      rows,
      [],
      new Set(),
      [],
      '',
      '',
      null,
      { setWinnersOverride: [] }
    )
    sorts = sort.mock.instances.filter(
      (a) => Array.isArray(a) && a.length === rows.length
    ).length
    expect(result.seasonAwards.firstToken.player).toBe('Example0')
    expect(result.seasonAwards.lastToken.player).toBe('Example127')
  } finally {
    sort.mockRestore()
  }
  expect(sorts).toBe(0)
})

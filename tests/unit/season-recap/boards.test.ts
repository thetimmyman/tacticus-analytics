import { raidReport } from '@/app/components/season-recap/raid'
import { expect, it } from 'vitest'
import {
  usageBoard,
  performanceBoard,
  seasonBoard
} from '@/app/components/season-recap/raid-boards'

it('keeps token scope, shows the split, and compares to the displayed roster including nonparticipants', () => {
  const board = usageBoard(
    'Starforge',
    '42',
    [],
    [
      {
        userId: 'one',
        displayName: 'Indigo',
        totalTokens: 0,
        bossTokens: 0,
        primeTokens: 0
      },
      {
        userId: 'two',
        displayName: 'Rose',
        totalTokens: 12,
        bossTokens: 9,
        primeTokens: 3
      },
      {
        userId: 'three',
        displayName: 'Mint',
        totalTokens: 6,
        bossTokens: 6,
        primeTokens: 0
      }
    ]
  )
  expect(board.period).toBe('Season 42 · All rarities')
  expect(board.stats.map((s) => s.value)).toEqual(['18', '15', '3', '6.0'])
  expect(board.rows.map((row) => [row.name, row.values, row.relative])).toEqual(
    [
      ['Rose', ['9', '3', '12'], 100],
      ['Mint', ['6', '0', '6'], 0],
      ['Indigo', ['0', '0', '0'], -100]
    ]
  )
})
it('uses the filtered battle counts instead of all-season counters when only some rarities are shown', () => {
  const board = usageBoard(
    'Starforge',
    '43',
    ['Epic', 'Legendary'],
    [
      {
        userId: 'one',
        displayName: 'Opal',
        totalTokens: 22,
        bossTokens: 18,
        primeTokens: 4,
        tokensByRarity: {
          common: 1,
          uncommon: 0,
          rare: 1,
          epic: 2,
          legendary: 6,
          mythic: 12
        }
      }
    ]
  )
  expect(board.period).toBe('Season 43 · Epic + Legendary')
  expect(board.rows[0]?.values).toEqual(['2', '6', '8'])
  expect(board.stats[0]?.value).toBe('8')
})
it('keeps the performance chart benchmark and target scores in their native units', () => {
  const options = {
    guild: 'Starforge',
    season: '43',
    history: false,
    rarities: ['Mythic'],
    compareMode: 'cluster-boss' as const,
    mode: 'target-weighted' as const,
    approximate: false,
    includePrimes: false,
    loopRange: { start: 1, end: 3 },
    players: [
      {
        displayName: 'Rose',
        performanceValue: 1.25,
        boss_hits: 5,
        prime_hits: 1,
        total_battles: 8
      }
    ]
  }
  const board = performanceBoard(options)
  expect(board.period).toContain('Loops 2–4')
  expect(board.rows[0]?.values).toContain('1.25')
  expect(board.rows[0]?.relative).toBe(25)
  expect(board.benchmark).toBe('vs target')
  const history = performanceBoard({
    ...options,
    mode: 'battle-weighted',
    history: true
  })
  expect(history.period).toContain('38–42')
  expect(history.benchmark).toBe('vs cluster')
  expect(history.rows[0]?.relative).toBe(1.25)
})
it('shares season-wide recorded token costs separately from the standard guild comparison', () => {
  const raid = raidReport(
    [
      {
        userId: 'participant',
        displayName: 'Indigo',
        damageType: 'Battle',
        damageDealt: 1200000,
        maxHp: 1200000,
        rarity: 'Epic',
        set: 1,
        Name: 'FixtureBossTwo',
        loopIndex: 0,
        encounterId: 0,
        remainingHp: 0,
        startedOn: null,
        completedOn: null,
        heroDetails: null
      }
    ],
    ['L4'],
    [{ playerId: 'participant', total_battles: 1, avg_vs_guild: 10 }]
  )
  const board = seasonBoard('Starforge', '44', raid)
  expect(board.stats.map((s) => s.value)).toEqual(['1', '1.2M', '1.2M', '0'])
  expect(board.rows[0]).toEqual({
    name: 'Indigo',
    values: ['1', '0', '1', '1.2M', '1.2M'],
    relative: 10
  })
})

it('uses the pooled or loop-filtered target tokens, distinguishes unscored from a real zero, and shows actual weights', () => {
  const opts = {
    guild: 'Starforge',
    season: '42',
    history: false,
    rarities: ['Mythic'],
    mode: 'target-weighted' as const,
    compareMode: 'guild' as const,
    approximate: false,
    includePrimes: true,
    players: [
      {
        playerId: 'one',
        displayName: 'Reef',
        performanceValue: 0,
        boss_hits: 30,
        prime_hits: 11,
        total_battles: 41,
        tokenRatioApplied: 0.45
      }
    ]
  }
  const targets = new Map([
    [
      'one',
      { tokensSpent: 6, scoredBossCount: 2, bossCount: 3, weightedScore: 0 }
    ]
  ])
  const target = performanceBoard({ ...opts, targets })
  expect(target.rows[0]).toMatchObject({
    values: ['6', '2/3', '0.00'],
    relative: -100
  })
  expect(performanceBoard(opts).rows[0]!.relative).toBeNull()
  expect(
    performanceBoard({ ...opts, mode: 'token-weighted' }).rows[0]?.values
  ).toContain('0.45×')
})

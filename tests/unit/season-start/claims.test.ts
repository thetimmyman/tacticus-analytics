import { describe, expect, it } from 'vitest'
import type { SeasonLineupEntry } from '@/app/lib/loki/season-configs'
import {
  claimSlotsFromLineup,
  parseClaimBody,
  parseSeasonNumber,
  slotLabel,
  toClaims
} from '@/app/lib/season-start/claims'

const encounter = (
  rarityIndex: number | null,
  set: number,
  encounterIndex: number,
  bossType: string
) => ({
  rarityIndex,
  set,
  encounterIndex,
  encounterType: 'Boss',
  bossType,
  unitId: null,
  boardId: null
})

const lineup = (
  encounters: SeasonLineupEntry['encounters']
): SeasonLineupEntry => ({
  season: 1,
  configId: 'sample',
  configVersion: 'sample',
  capturedAt: '2026-01-01T00:00:00.000Z',
  encounters
})

describe('claimSlotsFromLineup', () => {
  it('keeps the main boss of each uncommon, rare and epic set, in order', () => {
    const slots = claimSlotsFromLineup(
      lineup([
        encounter(3, 0, 0, 'SampleEpicBoss'),
        encounter(1, 1, 0, 'SampleSecond'),
        encounter(1, 0, 0, 'SampleFirst'),
        encounter(2, 0, 0, 'SampleRare'),
        encounter(1, 0, 1, 'SamplePrime'),
        encounter(0, 0, 0, 'SampleCommon'),
        encounter(4, 0, 0, 'SampleLegendary'),
        encounter(null, 0, 0, 'SampleNone'),
        encounter(1, 0, 0, 'SampleDuplicate'),
        encounter(1, 9, 0, 'SampleOutOfRange')
      ])
    )
    expect(slots.map((s) => [s.tier, s.set])).toEqual([
      [1, 0],
      [1, 1],
      [2, 0],
      [3, 0]
    ])
    expect(slots[0]?.bossName).toBe('Sample First')
  })

  it('is empty when the lineup is unknown', () => {
    expect(claimSlotsFromLineup(null)).toEqual([])
  })
})

describe('parseSeasonNumber', () => {
  it('accepts a positive whole number as text or number', () => {
    expect(parseSeasonNumber('114')).toBe(114)
    expect(parseSeasonNumber(114)).toBe(114)
  })

  it.each(['0', '-3', '1.5', 'abc', '', '1234567', null, undefined])(
    'rejects %s',
    (value) => {
      expect(() => parseSeasonNumber(value)).toThrow()
    }
  )
})

describe('parseClaimBody', () => {
  it('reads only the listed fields', () => {
    expect(
      parseClaimBody({
        season: 114,
        tier: 3,
        set: 2,
        guild_code: 'OTHER',
        claimed_by: 'someone-else'
      })
    ).toEqual({ season: 114, tier: 3, set: 2, playerId: null })
  })

  it('keeps a trimmed player id for officer assignment', () => {
    expect(
      parseClaimBody({ season: 1, tier: 1, set: 0, playerId: ' p-1 ' }).playerId
    ).toBe('p-1')
  })

  it.each([
    [null],
    [[]],
    [{ season: 1, tier: 4, set: 0 }],
    [{ season: 1, tier: '3', set: 0 }],
    [{ season: 1, tier: 3, set: 5 }],
    [{ season: 1, tier: 3, set: 1.5 }],
    [{ season: 0, tier: 3, set: 0 }],
    [{ season: 1, tier: 3, set: 0, playerId: '' }],
    [{ season: 1, tier: 3, set: 0, playerId: 'x'.repeat(129) }]
  ])('rejects %j', (body) => {
    expect(() => parseClaimBody(body)).toThrow()
  })
})

describe('toClaims', () => {
  it('names claimants and marks claims made by someone else as assigned', () => {
    const claims = toClaims(
      [
        { tier: 3, set_index: 0, player_id: 'p2', claimed_by: 'officer' },
        { tier: 1, set_index: 1, player_id: 'p1', claimed_by: 'u1' },
        { tier: 2, set_index: 0, player_id: 'gone', claimed_by: 'u9' },
        { tier: 7, set_index: 0, player_id: 'p1', claimed_by: 'u1' }
      ],
      new Map([
        ['p1', 'Sample One'],
        ['p2', 'Sample Two']
      ]),
      new Map([
        ['p1', 'u1'],
        ['p2', 'u2']
      ])
    )
    expect(claims).toEqual([
      {
        tier: 1,
        set: 1,
        playerId: 'p1',
        playerName: 'Sample One',
        assigned: false
      },
      {
        tier: 2,
        set: 0,
        playerId: 'gone',
        playerName: 'Former member',
        assigned: true
      },
      {
        tier: 3,
        set: 0,
        playerId: 'p2',
        playerName: 'Sample Two',
        assigned: true
      }
    ])
  })
})

describe('slotLabel', () => {
  it('shows sets one based', () => {
    expect(slotLabel({ tier: 3, set: 0 })).toBe('E1')
    expect(slotLabel({ tier: 1, set: 4 })).toBe('U5')
  })
})

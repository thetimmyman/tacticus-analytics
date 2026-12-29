import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  calculateTokenAvailability,
  MAX_TOKENS
} from '@/app/lib/calculations/token-calculation'

vi.mock('@/app/lib/db', () => ({
  db: vi.fn()
}))

vi.mock('@/app/lib/data/token-usage', () => ({
  getTokenUsage: vi.fn()
}))

// token-calculation is deliberately NOT mocked: the overlay's merge must run the real engine.

const HOUR_MS = 60 * 60 * 1000
const NOW_MS = Date.parse('2026-06-01T00:00:00.000Z')

function isoMinusHours(hours: number): string {
  return new Date(NOW_MS - hours * HOUR_MS).toISOString()
}

describe('getTokenUsageOverlay', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.useFakeTimers()
    vi.setSystemTime(new Date(NOW_MS))
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('normalizes UUID guild identifiers before usage and battle queries', async () => {
    const inputGuild = 'ABCDEFAB-CDEF-4ABC-8DEF-ABCDEFABCDEF'
    const canonicalGuild = 'abcdefab-cdef-4abc-8def-abcdefabcdef'
    const eq = vi.fn().mockReturnThis()
    const query = {
      select: vi.fn().mockReturnThis(),
      eq,
      in: vi.fn().mockReturnThis(),
      not: vi.fn().mockReturnThis(),
      order: vi.fn().mockResolvedValue({ data: [] })
    }
    const mockSupabase = {
      from: vi.fn().mockReturnValue(query)
    }

    const { db } = await import('@/app/lib/db')
    vi.mocked(db).mockResolvedValue(mockSupabase as never)

    const { getTokenUsage } = await import('@/app/lib/data/token-usage')
    vi.mocked(getTokenUsage).mockResolvedValue([
      {
        player_id: 'player-1',
        display_name: 'Player One',
        tokens_used: 12,
        max_possible: 18,
        tokens_below_offender: false,
        tokens_below_abuser: false
      }
    ])

    const { getTokenUsageOverlay } =
      await import('@/app/lib/data/token-usage-overlay')
    await getTokenUsageOverlay(inputGuild, '100')

    expect(getTokenUsage).toHaveBeenCalledWith(canonicalGuild, '100')
    expect(eq).toHaveBeenCalledWith('Guild', canonicalGuild)
  })

  it('overlays the REAL calculated availability per player from live battle rows', async () => {
    const rawBattles = [
      {
        userId: 'p-spender',
        displayName: 'Spender',
        damageType: 'Battle',
        startedOn: isoMinusHours(5)
      },
      {
        userId: 'p-spender',
        displayName: 'Spender',
        damageType: 'Battle',
        startedOn: isoMinusHours(4)
      },
      {
        userId: 'p-spender',
        displayName: 'Spender',
        damageType: 'Battle',
        startedOn: isoMinusHours(3)
      }
    ]

    const order = vi.fn().mockResolvedValue({ data: rawBattles })
    const query = {
      select: vi.fn().mockReturnThis(),
      eq: vi.fn().mockReturnThis(),
      in: vi.fn().mockReturnThis(),
      not: vi.fn().mockReturnThis(),
      order
    }
    const mockSupabase = { from: vi.fn().mockReturnValue(query) }

    const { db } = await import('@/app/lib/db')
    vi.mocked(db).mockResolvedValue(mockSupabase as never)

    const { getTokenUsage } = await import('@/app/lib/data/token-usage')
    vi.mocked(getTokenUsage).mockResolvedValue([
      {
        player_id: 'p-spender',
        display_name: 'Spender',
        tokens_used: 3,
        max_possible: 18,
        tokens_below_offender: false,
        tokens_below_abuser: false
      },
      {
        player_id: 'p-idler',
        display_name: 'Idler',
        tokens_used: 0,
        max_possible: 18,
        tokens_below_offender: false,
        tokens_below_abuser: false
      }
    ])

    const { getTokenUsageOverlay } =
      await import('@/app/lib/data/token-usage-overlay')
    const rows = await getTokenUsageOverlay('guild-x', '100')

    const spenderExpected = calculateTokenAvailability([
      {
        displayName: 'Spender',
        damageType: 'Battle',
        startedOn: isoMinusHours(5)
      },
      {
        displayName: 'Spender',
        damageType: 'Battle',
        startedOn: isoMinusHours(4)
      },
      {
        displayName: 'Spender',
        damageType: 'Battle',
        startedOn: isoMinusHours(3)
      }
    ])

    const spenderRow = rows.find((r) => r.display_name === 'Spender')
    expect(spenderRow).toBeDefined()
    expect(spenderRow?.tokens_available).toBe(spenderExpected.tokensAvailable)
    expect(spenderRow?.token_next_in_seconds).toBe(
      spenderExpected.tokenNextSeconds ?? null
    )
    expect(spenderRow?.tokens_available).toBe(0)
    expect(spenderRow?.tokens_available).not.toBe(spenderRow?.tokens_used)

    // No battles => full token cap, not the usage row's tokens_used of 0.
    const idlerRow = rows.find((r) => r.display_name === 'Idler')
    expect(idlerRow?.tokens_available).toBe(MAX_TOKENS)
    expect(idlerRow?.token_next_in_seconds).toBeNull()
  })

  it('charges battles to the player ID that fought them, not to a namesake', async () => {
    const battle = (userId: string | null, displayName: string) => ({
      userId,
      displayName,
      damageType: 'Battle',
      startedOn: isoMinusHours(3)
    })
    const query = {
      select: vi.fn().mockReturnThis(),
      eq: vi.fn().mockReturnThis(),
      in: vi.fn().mockReturnThis(),
      not: vi.fn().mockReturnThis(),
      order: vi.fn().mockResolvedValue({
        data: [
          battle('p-spender', 'SameName'),
          battle('p-spender', 'Name before a rename'),
          battle('p-spender', 'SameName'),
          battle(null, 'SameName')
        ]
      })
    }
    const { db } = await import('@/app/lib/db')
    vi.mocked(db).mockResolvedValue({
      from: vi.fn().mockReturnValue(query)
    } as never)
    const { getTokenUsage } = await import('@/app/lib/data/token-usage')
    vi.mocked(getTokenUsage).mockResolvedValue(
      ['p-spender', 'p-idler'].map((player_id) => ({
        player_id,
        display_name: 'SameName',
        tokens_used: 0,
        max_possible: 18,
        tokens_below_offender: false,
        tokens_below_abuser: false
      }))
    )

    const { getTokenUsageOverlay } =
      await import('@/app/lib/data/token-usage-overlay')
    const rows = await getTokenUsageOverlay('guild-x', '100')

    expect(rows.map((row) => [row.player_id, row.tokens_available])).toEqual([
      ['p-spender', 0],
      ['p-idler', MAX_TOKENS]
    ])
  })
  it('counts an identified battle without a name but does not relink erased history', async () => {
    const battle = (userId: string | null, displayName: string | null) => ({
      userId,
      displayName,
      damageType: 'Battle',
      startedOn: isoMinusHours(3)
    })
    const not = vi.fn().mockReturnThis()
    const query = {
      select: vi.fn().mockReturnThis(),
      eq: vi.fn().mockReturnThis(),
      in: vi.fn().mockReturnThis(),
      not,
      order: vi.fn().mockResolvedValue({
        data: [
          battle('identified', null),
          battle('identified', ''),
          battle('identified', ' '),
          battle(null, 'Current'),
          battle('erased', '[DELETED_USER_1770000000000]')
        ]
      })
    }
    const { db } = await import('@/app/lib/db')
    vi.mocked(db).mockResolvedValue({
      from: vi.fn().mockReturnValue(query)
    } as never)
    const { getTokenUsage } = await import('@/app/lib/data/token-usage')
    vi.mocked(getTokenUsage).mockResolvedValue(
      [
        ['identified', 'Current'],
        ['erased', 'Current'],
        ['erased', '[DELETED_USER_1770000000000]'],
        ['other', 'Current']
      ].map(([player_id, display_name]) => ({
        player_id,
        display_name,
        tokens_used: 0,
        max_possible: 18,
        tokens_below_offender: false,
        tokens_below_abuser: false
      }))
    )
    const { getTokenUsageOverlay } =
      await import('@/app/lib/data/token-usage-overlay')
    const rows = await getTokenUsageOverlay('guild-x', '100')
    expect(rows[0]?.tokens_available).toBe(0)
    expect(rows[1]?.tokens_available).toBe(MAX_TOKENS)
    expect(rows[2]?.tokens_available).toBeLessThan(MAX_TOKENS)
    expect(rows[3]?.tokens_available).toBe(MAX_TOKENS)
    expect(not).not.toHaveBeenCalledWith('displayName', 'is', null)
  })
})

describe('personal token availability', () => {
  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  it('replays only matching live history across midnight and refresh boundaries', async () => {
    vi.useFakeTimers()
    vi.setSystemTime(NOW_MS - 1)
    const engine = await import('@/app/lib/calculations/token-calculation')
    const replay = vi.spyOn(engine, 'calculateTokenAvailability')
    const { getPersonalTokenAvailability } =
      await import('@/app/lib/data/token-usage-overlay')
    const member = { player_id: 'own', display_name: 'Current' }
    const hit = {
      userId: 'own',
      displayName: 'Earlier',
      damageType: 'Battle',
      startedOn: isoMinusHours(12)
    }
    const query = {
      select: vi.fn().mockReturnThis(),
      eq: vi.fn().mockReturnThis(),
      in: vi.fn().mockReturnThis(),
      not: vi.fn().mockReturnThis(),
      order: vi.fn().mockResolvedValue({
        data: [
          {
            ...hit,
            userId: 'other',
            displayName: 'Current',
            get startedOn(): string {
              throw new Error('unrelated history')
            }
          },
          {
            ...hit,
            displayName: '[DELETED_USER_123]',
            startedOn: isoMinusHours(2)
          },
          { ...hit, displayName: null, startedOn: isoMinusHours(4) },
          hit,
          { ...hit, damageType: 'Bomb', startedOn: isoMinusHours(18) }
        ]
      })
    }
    const client = { from: vi.fn(() => query) }
    const load = () =>
      getPersonalTokenAvailability(client as never, 'TEST', member)
    expect(await load()).toMatchObject({
      tokensAvailable: 0,
      tokenNextSeconds: 1,
      bombsAvailable: 0,
      bombNextSeconds: 1
    })
    expect(replay).toHaveBeenCalledTimes(1)
    expect(replay.mock.calls[0]?.[0]).toHaveLength(3)
    expect(query.eq.mock.calls).toEqual([['Guild', 'TEST']])
    vi.setSystemTime(NOW_MS)
    expect(await load()).toMatchObject({
      tokensAvailable: 1,
      tokenNextSeconds: null,
      bombsAvailable: 1,
      bombNextSeconds: null
    })
    expect(client.from).toHaveBeenCalledTimes(2)
  })

  it('skips history for an erased member', async () => {
    const { getPersonalTokenAvailability } =
      await import('@/app/lib/data/token-usage-overlay')
    const client = { from: vi.fn() }
    expect(
      await getPersonalTokenAvailability(client as never, 'TEST', {
        player_id: 'own',
        display_name: '[DELETED_USER_123]'
      })
    ).toBeUndefined()
    expect(client.from).not.toHaveBeenCalled()
  })
})

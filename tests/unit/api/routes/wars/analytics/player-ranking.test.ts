import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { NextRequest } from 'next/server'
import { AuthError } from '@/app/lib/auth'

// The flag gates the route (404) before any auth or DB work; the guild comes from the session, and
// serviceDb runs only after the membership check.

let mockRequireMembership: ReturnType<typeof vi.fn>
let mockServiceDb: ReturnType<typeof vi.fn>
let flagEnabled: boolean

type MockRow = Record<string, string | number | boolean | null | object>
type MockResult =
  { data: MockRow[]; error: null } | { data: null; error: { message: string } }

type TableData = Record<string, MockResult>

/** `.range()` slices like PostgREST, so the page-until-short loop really runs. */
function buildSupabaseMock(
  tables: TableData,
  calls: Record<string, unknown[][]>,
  cap = 1000
) {
  return {
    from(table: string) {
      const result = tables[table] ?? { data: [], error: null }
      const chain: Record<string, unknown> = {}
      let rangeArgs: [number, number] | null = null
      const record =
        (method: string) =>
        (...args: (string | number)[]) => {
          calls[table] = calls[table] ?? []
          calls[table]!.push([method, ...args])
          if (method === 'range') {
            rangeArgs = [args[0] as number, args[1] as number]
          }
          return chain
        }
      for (const m of ['select', 'eq', 'in', 'order', 'limit', 'range']) {
        chain[m] = record(m)
      }
      chain.then = (resolve: (v: MockResult) => void) => {
        const offset = rangeArgs?.[0] ?? 0
        const end = Math.min(offset + cap, (rangeArgs?.[1] ?? cap - 1) + 1)
        const sliced = result.data
          ? {
              ...result,
              count: result.data.length,
              data: result.data.slice(offset, end).map((row, index) => ({
                id: 'sample-' + (offset + index),
                ...row
              }))
            }
          : result
        return Promise.resolve(sliced).then(resolve)
      }
      return chain
    }
  }
}

const postRanking = async (body?: object | null) => {
  const routeModule =
    await import('@/app/api/wars/analytics/player-ranking/route')
  return routeModule.POST(
    new NextRequest('http://localhost/api/wars/analytics/player-ranking', {
      method: 'POST',
      body: JSON.stringify(
        body === undefined ? { formulaVersion: 'war-ranking-v1' } : body
      )
    })
  )
}

describe('POST /api/wars/analytics/player-ranking', () => {
  let queryCalls: Record<string, unknown[][]>

  beforeEach(() => {
    vi.resetModules()
    flagEnabled = true
    queryCalls = {}
    mockRequireMembership = vi.fn()
    mockServiceDb = vi.fn()

    vi.doMock('@/app/lib/auth', () => ({
      AuthError,
      requireActiveMembershipForApi: mockRequireMembership
    }))
    vi.doMock('@/app/lib/db', () => ({
      serviceDb: mockServiceDb
    }))
    vi.doMock('@/app/lib/utils/feature-flags', () => ({
      isFeatureEnabled: vi.fn(() => flagEnabled)
    }))
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('C6: returns 404 with the flag OFF — before auth and before any DB work', async () => {
    flagEnabled = false
    const response = await postRanking()
    expect(response.status).toBe(404)
    expect(mockRequireMembership).not.toHaveBeenCalled()
    expect(mockServiceDb).not.toHaveBeenCalled()
  })

  it('returns 401 when unauthenticated', async () => {
    mockRequireMembership.mockRejectedValue(
      new AuthError('Authentication required', 'UNAUTHENTICATED')
    )
    const response = await postRanking()
    expect(response.status).toBe(401)
  })

  it('C5 ordering: serviceDb is never reached when membership is rejected', async () => {
    mockRequireMembership.mockRejectedValue(
      new AuthError('Current guild membership required', 'ONBOARDING_REQUIRED')
    )
    const response = await postRanking()
    expect(response.status).toBe(403)
    expect(mockServiceDb).not.toHaveBeenCalled()
  })

  it('returns 400 when the user has no guild code', async () => {
    mockRequireMembership.mockResolvedValue({ profile: { guild_code: null } })
    const response = await postRanking()
    expect(response.status).toBe(400)
    expect(mockServiceDb).not.toHaveBeenCalled()
  })

  it('a JSON `null` body gets defaults — never a 500', async () => {
    mockRequireMembership.mockResolvedValue({ profile: { guild_code: 'AAAA' } })
    mockServiceDb.mockReturnValue(buildSupabaseMock({}, queryCalls))
    const response = await postRanking(null)
    expect(response.status).toBe(200)
  })

  it('paginates the battle fetch until a short page — a ceiling-sized set is not silently truncated', async () => {
    mockRequireMembership.mockResolvedValue({ profile: { guild_code: 'AAAA' } })
    const rows = Array.from({ length: 1005 }, (_, i) => ({
      war_id: 'w1',
      zone_id: 'z1',
      player_id: 'P1',
      player_name: 'Alpha',
      is_guild_member: true,
      defender_player_id: 'enemy-1',
      score_earned: 0,
      attempt_result: null, // excluded rows still count into `battles`
      attempt_end_time: `2026-01-01T00:00:${String(i % 60).padStart(2, '0')}Z`
    }))
    mockServiceDb.mockReturnValue(
      buildSupabaseMock(
        {
          guild_war_matches: { data: [{ war_id: 'w1' }], error: null },
          guild_war_battles: { data: rows, error: null },
          guild_war_zone_events: { data: [], error: null }
        },
        queryCalls
      )
    )

    const response = await postRanking()
    expect(response.status).toBe(200)
    const body = await response.json()
    expect(body.players[0].battles).toBe(1005)
    const rangeCalls = (queryCalls['guild_war_battles'] ?? []).filter(
      (c) => c[0] === 'range'
    )
    expect(rangeCalls).toEqual([
      ['range', 0, 999],
      ['range', 1000, 1999]
    ])
  })

  it('reads short server pages through the last zone event and battle', async () => {
    mockRequireMembership.mockResolvedValue({ profile: { guild_code: 'AAAA' } })
    const rows = Array.from({ length: 3 }, (_, i) => ({
      war_id: 'w1',
      zone_id: 'z' + i,
      player_id: 'p',
      is_guild_member: true,
      attempt_result: null
    }))
    mockServiceDb.mockReturnValue(
      buildSupabaseMock(
        {
          guild_war_matches: { data: [{ war_id: 'w1' }], error: null },
          guild_war_battles: { data: rows, error: null },
          guild_war_zone_events: {
            data: rows.map((row) => ({ ...row, event_type: 'zoneDestroyed' })),
            error: null
          }
        },
        queryCalls,
        2
      )
    )
    const res = await postRanking()
    expect(res.status).toBe(200)
    expect((await res.json()).zoneEventPopulation).toBe(3)
    for (const table of ['guild_war_battles', 'guild_war_zone_events'])
      expect(queryCalls[table]).toContainEqual(['range', 2, 1001])
  })
  it('applies the selected season before taking the latest matches within it', async () => {
    mockRequireMembership.mockResolvedValue({ profile: { guild_code: 'AAAA' } })
    mockServiceDb.mockReturnValue(buildSupabaseMock({}, queryCalls))
    const response = await postRanking({ warSeason: 16, warCount: 6 })
    expect(response.status).toBe(200)
    const calls = queryCalls.guild_war_matches!
    expect(calls).toContainEqual(['eq', 'war_season', 16])
    expect(calls.findIndex((call) => call[1] === 'war_season')).toBeLessThan(
      calls.findIndex((call) => call[0] === 'limit')
    )
    expect(calls).toContainEqual(['order', 'war_id', { ascending: false }])
  })
  it.each(['sixteen', 16.5, -3])(
    'rejects a malformed season instead of switching to the latest wars: %s',
    async (warSeason) => {
      mockRequireMembership.mockResolvedValue({
        profile: { guild_code: 'AAAA' }
      })
      mockServiceDb.mockReturnValue(buildSupabaseMock({}, queryCalls))
      expect((await postRanking({ warSeason })).status).toBe(400)
    }
  )

  it('rejects an unknown formulaVersion', async () => {
    mockRequireMembership.mockResolvedValue({ profile: { guild_code: 'AAAA' } })
    mockServiceDb.mockReturnValue(buildSupabaseMock({}, queryCalls))
    const response = await postRanking({ formulaVersion: 'homebrew-v9' })
    expect(response.status).toBe(400)
  })

  it('C5: derives the guild from the SESSION — a guild field in the body is ignored', async () => {
    mockRequireMembership.mockResolvedValue({ profile: { guild_code: 'AAAA' } })
    mockServiceDb.mockReturnValue(
      buildSupabaseMock(
        {
          guild_war_matches: { data: [{ war_id: 'w1' }], error: null },
          guild_war_battles: { data: [], error: null },
          guild_war_zone_events: { data: [], error: null }
        },
        queryCalls
      )
    )

    const response = await postRanking({
      formulaVersion: 'war-ranking-v1',
      guildCode: 'EVIL',
      guild_code: 'EVIL'
    })
    expect(response.status).toBe(200)

    for (const table of [
      'guild_war_matches',
      'guild_war_battles',
      'guild_war_zone_events'
    ]) {
      const eqCalls = (queryCalls[table] ?? []).filter(
        (c) => c[0] === 'eq' && c[1] === 'guild_code'
      )
      expect(eqCalls, `${table} guild_code filter`).toEqual([
        ['eq', 'guild_code', 'AAAA']
      ])
    }
  })

  it('initializes the solver before checking a last-page opponent capture and scoring members', async () => {
    const count = 4096
    const flags = new Uint8Array(count + 1).fill(1)
    flags[count - 1] = 2
    const captures = vi.fn(() => flags)
    let ready = false
    vi.doMock('@/app/lib/boss-assignments/init-node-solver', () => ({
      initNodeSolver: async () => {
        ready = true
      }
    }))
    vi.doMock('@tacticus/solver-core/wasmLoader', () => ({
      plannerBatch: (name: string) =>
        ready && name === 'war_zone_captures' ? captures : null
    }))
    try {
      mockRequireMembership.mockResolvedValue({
        profile: { guild_code: 'AAAA' }
      })
      const zone = { war_id: 'w1', zone_id: 'z1' }
      const battles = Array.from({ length: count }, (_, i) => ({
        ...zone,
        player_id: 'member',
        is_guild_member: i === 0,
        attempt_result: i === count - 1 ? 'win' : 'loss'
      }))
      mockServiceDb.mockReturnValue(
        buildSupabaseMock(
          {
            guild_war_matches: { data: [{ war_id: 'w1' }], error: null },
            guild_war_zone_events: {
              data: [{ ...zone, event_type: 'zoneDestroyed' }],
              error: null
            },
            guild_war_battles: { data: battles, error: null }
          },
          queryCalls
        )
      )
      const body = await (await postRanking()).json()
      expect(captures).toHaveBeenCalledTimes(1)
      expect(body.excludedWars).toEqual([])
      expect(body.scoredBattles).toBe(1)
      expect(body.players[0].losses).toBe(1)
    } finally {
      vi.doUnmock('@/app/lib/boss-assignments/init-node-solver')
      vi.doUnmock('@tacticus/solver-core/wasmLoader')
    }
  })

  it('batches member points across pages, including excluded attacks', async () => {
    const initNodeSolver = vi.fn().mockResolvedValue(true)
    const totals = [525, 0, 0, 0, 0, 0, 5, 0, 0, 9000, 0, 0, 0, 0, 0, 1, 0, 0]
    const batch = vi.fn().mockReturnValue(new Float64Array(totals))
    vi.doMock('@/app/lib/boss-assignments/init-node-solver', () => ({
      initNodeSolver
    }))
    vi.doMock('@tacticus/solver-core/wasmLoader', () => ({
      plannerBatch: () => batch
    }))
    try {
      mockRequireMembership.mockResolvedValue({
        profile: { guild_code: 'AAAA' }
      })
      mockServiceDb.mockReturnValue(
        buildSupabaseMock(
          {
            guild_war_matches: {
              data: [{ war_id: 'w1' }, { war_id: 'w2' }],
              error: null
            },
            guild_war_zone_events: {
              data: [
                { war_id: 'w1', zone_id: 'z1', event_type: 'zoneDestroyed' }
              ],
              error: null
            },
            guild_war_battles: {
              data: [50, 100, 125, 126, 5000, 9000, 7000].map(
                (score_earned, i) => ({
                  war_id: i === 5 ? 'w2' : 'w1',
                  player_id: i === 5 ? 'P2' : 'P1',
                  is_guild_member: i !== 6,
                  zone_id: 'z1',
                  attempt_result: i === 6 ? 'win' : null,
                  score_earned
                })
              ),
              error: null
            }
          },
          queryCalls,
          2
        )
      )
      const result = await (await postRanking()).json()
      expect(initNodeSolver).toHaveBeenCalledTimes(1)
      expect(batch).toHaveBeenCalledExactlyOnceWith(
        Uint32Array.of(0, 0, 4, 0, 0, 4, 0, 0, 4, 0, 0, 4, 0, 0, 4, 1, 1, 4),
        Float64Array.of(50, 0, 100, 0, 125, 0, 126, 0, 5000, 0, 9000, 0),
        2,
        2
      )
      expect(
        result.players.map(
          (p: { normalizedPoints: number }) => p.normalizedPoints
        )
      ).toEqual([9000, 525])
      batch.mockReturnValueOnce(
        Float64Array.from(totals, (v, i) => (i === 9 ? 456 : i === 0 ? 123 : v))
      )
      expect(
        (await (await postRanking()).json()).players[0].normalizedPoints
      ).toBe(456)
      const replace = (slot: number, value: number) =>
        totals.map((v, i) => (i === slot ? value : v))
      for (const invalid of [
        [1],
        replace(0, Infinity),
        replace(1, NaN),
        replace(6, 4),
        replace(6, 0.5),
        replace(7, -1)
      ]) {
        batch.mockReturnValueOnce(new Float64Array(invalid))
        expect(await (await postRanking()).json()).toEqual(result)
      }
    } finally {
      vi.doUnmock('@/app/lib/boss-assignments/init-node-solver')
      vi.doUnmock('@tacticus/solver-core/wasmLoader')
    }
  })
  it('scores battles and reports exclusions with visible reasons', async () => {
    mockRequireMembership.mockResolvedValue({ profile: { guild_code: 'AAAA' } })
    const win = {
      war_id: 'w1',
      zone_id: 'z1',
      player_id: 'P1',
      player_name: 'Alpha',
      is_guild_member: true,
      defender_player_id: 'enemy-1',
      score_earned: 1600,
      attempt_result: 'win',
      attempt_end_time: '2026-01-01T00:00:00Z',
      buffs: [
        { scope: 'Global', abilityId: 'EnvDefenderHealthBuff2' },
        { scope: 'Global', abilityId: 'EnvDefenderHealthBuff2' }
      ],
      attacker_units_json: Array.from({ length: 5 }, () => ({
        unitId: 'a',
        remainingHPAfter: 100
      })),
      defender_units_json: Array.from({ length: 5 }, () => ({
        unitId: 'd',
        remainingHPBefore: 500,
        remainingHPAfter: 0
      })),
      attacker_units_lost: 0
    }
    mockServiceDb.mockReturnValue(
      buildSupabaseMock(
        {
          guild_war_matches: { data: [{ war_id: 'w1' }], error: null },
          guild_war_battles: {
            data: [win, { ...win, attempt_result: null, score_earned: 0 }],
            error: null
          },
          guild_war_zone_events: {
            data: [
              { war_id: 'w1', zone_id: 'z1', event_type: 'zoneDestroyed' }
            ],
            error: null
          }
        },
        queryCalls
      )
    )

    const response = await postRanking()
    expect(response.status).toBe(200)
    const body = await response.json()
    expect(body.formulaVersion).toBe('war-ranking-v1')
    expect(body.players).toHaveLength(1)
    expect(body.players[0].totalMultiplier).toBe(3.0)
    expect(body.players[0].excluded).toBe(1)
    expect(body.excludedBattles['no-result']).toBe(1)
    expect(body.zoneEventPopulation).toBe(1)
    expect(body.excludedWars).toEqual([])
  })

  it('C7: a war failing the zone-events cross-check is excluded with a visible reason', async () => {
    mockRequireMembership.mockResolvedValue({ profile: { guild_code: 'AAAA' } })
    mockServiceDb.mockReturnValue(
      buildSupabaseMock(
        {
          guild_war_matches: { data: [{ war_id: 'w1' }], error: null },
          guild_war_battles: { data: [], error: null },
          guild_war_zone_events: {
            data: [
              { war_id: 'w1', zone_id: 'z9', event_type: 'zoneDestroyed' }
            ],
            error: null
          }
        },
        queryCalls
      )
    )

    const response = await postRanking()
    const body = await response.json()
    expect(response.status).toBe(200)
    expect(body.excludedWars).toHaveLength(1)
    expect(body.excludedWars[0].warId).toBe('w1')
    expect(body.excludedWars[0].reason).toContain('zone-events-mismatch')
    expect(body.wars).toEqual([])
  })
})

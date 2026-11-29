import { beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'
import { Errors } from '@/app/lib/errors/AppError'
import type { Database } from '@/app/lib/db'
import type { MlTrainingRpcRow } from '@/app/lib/ml/row-mappers'

const mocks = vi.hoisted(() => ({
  authorizeMlRouteScope: vi.fn(),
  callUntypedMlRpc: vi.fn(),
  loggerInfo: vi.fn(),
  loggerError: vi.fn()
}))

vi.mock('@/app/lib/ml/route-helpers', () => ({
  authorizeMlRouteScope: mocks.authorizeMlRouteScope,
  callUntypedMlRpc: mocks.callUntypedMlRpc
}))

vi.mock('@/app/lib/logging', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/app/lib/logging')>()
  return {
    ...actual,
    createComponentLogger: () => ({
      info: mocks.loggerInfo,
      error: mocks.loggerError,
      warn: vi.fn(),
      debug: vi.fn()
    })
  }
})

import { GET } from '@/app/api/ml/training-features/route'

const makeRpcRow = (
  overrides: Partial<MlTrainingRpcRow> = {}
): MlTrainingRpcRow => ({
  guild_code: 'SYN-GUILD',
  season: '99',
  loop_index: 1,
  boss_type: 'Mortarion',
  encounter_index: 0,
  rarity: 'Legendary',
  set_num: 4,
  rarity_set: 'L5',
  guild_attack_count: 10,
  unique_players: 6,
  total_damage: 100_000,
  avg_damage: 10_000,
  max_damage: 15_000,
  max_hp: 200_000,
  avg_damage_pct_hp: 5,
  previous_loop_avg_damage: 9_500,
  rolling3_avg_damage: 9_800,
  trend_vs_prev_pct: 5.26,
  meta_attack_count: 30,
  meta_damage_avg: 11_000,
  meta_damage_p75: 12_000,
  meta_damage_p90: 14_000,
  meta_gap_pct: -9.09,
  data_density: 'sufficient',
  is_cold_start: false,
  has_meta_baseline: true,
  generated_at: '2026-07-06T12:00:00.000Z',
  ...overrides
})

describe('GET /api/ml/training-features', () => {
  const supabase = {} as Database

  beforeEach(() => {
    vi.clearAllMocks()
    mocks.authorizeMlRouteScope.mockResolvedValue({
      guildCode: 'SYN-GUILD',
      clusterCode: 'SYN-CLUSTER',
      supabase
    })
  })

  it('passes normalized guildCode and clusterCode to the RPC, sorts seasons numerically, and aligns coldStartRows to isColdStart', async () => {
    mocks.callUntypedMlRpc.mockResolvedValue({
      data: [
        makeRpcRow({
          season: '100',
          data_density: 'sparse',
          is_cold_start: true
        }),
        makeRpcRow({
          season: '99',
          data_density: 'cold_start',
          is_cold_start: false
        }),
        makeRpcRow({
          season: '98',
          data_density: 'sufficient',
          is_cold_start: true
        }),
        makeRpcRow({
          season: '101',
          data_density: 'sufficient',
          is_cold_start: false
        })
      ],
      error: null
    })

    const request = new NextRequest(
      'http://localhost/api/ml/training-features?guild=%20syn-guild%20&cluster=%20syn-cluster%20'
    )
    const response = await GET(request)
    expect(response.status).toBe(200)

    expect(mocks.callUntypedMlRpc).toHaveBeenCalledWith(
      supabase,
      'get_ml_training_features',
      {
        p_guild_code: 'SYN-GUILD',
        p_seasons: undefined,
        p_cluster_code: 'SYN-CLUSTER',
        p_min_meta_attacks: 25,
        p_min_loop_samples: 2,
        p_limit: 5000
      }
    )

    const body = await response.json()
    expect(body.guildCode).toBe('SYN-GUILD')
    expect(body.seasons).toEqual(['98', '99', '100', '101'])
    expect(body.summary).toEqual({
      totalRows: 4,
      coldStartRows: 2,
      sparseRows: 1,
      sufficientRows: 2
    })
  })

  it('runs auth before parsing positive integer query params and logs invalid params inside try/catch', async () => {
    mocks.authorizeMlRouteScope.mockRejectedValueOnce(
      Errors.unauthorized('Authentication required')
    )

    const unauthRequest = new NextRequest(
      'http://localhost/api/ml/training-features?guild=syn-guild&limit=42abc'
    )
    const unauthResponse = await GET(unauthRequest)
    expect(unauthResponse.status).toBe(401)
    expect(mocks.callUntypedMlRpc).not.toHaveBeenCalled()

    const badParamRequest = new NextRequest(
      'http://localhost/api/ml/training-features?guild=syn-guild&limit=42abc'
    )
    const badParamResponse = await GET(badParamRequest)
    expect(badParamResponse.status).toBe(400)
    expect(mocks.loggerError).toHaveBeenCalledWith(
      expect.objectContaining({
        error: expect.stringContaining('Invalid positive integer')
      }),
      'ML training features request failed'
    )
    expect(mocks.callUntypedMlRpc).not.toHaveBeenCalled()
  })

  it('sorts and deduplicates explicit seasons query parameter numerically', async () => {
    mocks.callUntypedMlRpc.mockResolvedValue({
      data: [],
      error: null
    })

    const request = new NextRequest(
      'http://localhost/api/ml/training-features?guild=syn-guild&seasons=100,98,99,100'
    )
    const response = await GET(request)
    expect(response.status).toBe(200)

    const body = await response.json()
    expect(body.seasons).toEqual(['98', '99', '100'])
    expect(mocks.callUntypedMlRpc).toHaveBeenCalledWith(
      supabase,
      'get_ml_training_features',
      expect.objectContaining({
        p_seasons: ['98', '99', '100']
      })
    )
  })
})

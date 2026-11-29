import { beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'
import { Errors } from '@/app/lib/errors/AppError'
import type { Database } from '@/app/lib/db'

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

import { GET } from '@/app/api/ml/inference-inputs/route'

describe('GET /api/ml/inference-inputs', () => {
  const supabase = {} as Database

  beforeEach(() => {
    vi.clearAllMocks()
    mocks.authorizeMlRouteScope.mockResolvedValue({
      guildCode: 'SYN-GUILD',
      clusterCode: 'SYN-CLUSTER',
      supabase
    })
  })

  it('passes normalized guildCode and clusterCode to the RPC and preserves expectedRange invariants', async () => {
    mocks.callUntypedMlRpc.mockResolvedValue({
      data: [
        {
          season: '100',
          boss_type: 'Mortarion',
          encounter_index: 0,
          rarity: 'Legendary',
          set_num: 4,
          rarity_set: 'L5',
          latest_loop_index: 3,
          latest_loop_avg_damage: 900,
          latest_loop_attack_count: 5,
          rolling3_avg_damage: 950,
          trend_vs_prev_pct: -12,
          meta_attack_count: 30,
          meta_damage_avg: 1_000,
          meta_damage_p75: 1_100,
          meta_damage_p90: null,
          recommended_baseline_damage: 1_000,
          confidence_tier: 'medium',
          cold_start_reason: null,
          is_cold_start: true,
          has_meta_baseline: true,
          generated_at: '2026-07-06T12:00:00.000Z'
        }
      ],
      error: null
    })

    const request = new NextRequest(
      'http://localhost/api/ml/inference-inputs?guild=%20syn-guild%20&cluster=%20syn-cluster%20&season=100'
    )
    const response = await GET(request)
    expect(response.status).toBe(200)

    expect(mocks.callUntypedMlRpc).toHaveBeenCalledWith(
      supabase,
      'get_ml_inference_inputs',
      {
        p_guild_code: 'SYN-GUILD',
        p_season: '100',
        p_cluster_code: 'SYN-CLUSTER',
        p_min_meta_attacks: 25,
        p_min_loop_samples: 2
      }
    )

    const body = await response.json()
    expect(body.guildCode).toBe('SYN-GUILD')
    expect(body.summary.coldStartRows).toBe(1)
    expect(body.rows[0].expectedRange).toEqual({ low: 1_100, high: 1_100 })
    expect(body.rows[0].uncertaintyPct).toBe(0)
  })

  it('runs auth before parsing positive integer query params and logs invalid params inside try/catch', async () => {
    mocks.authorizeMlRouteScope.mockRejectedValueOnce(
      Errors.unauthorized('Authentication required')
    )

    const unauthRequest = new NextRequest(
      'http://localhost/api/ml/inference-inputs?guild=syn-guild&minMetaAttacks=10xyz'
    )
    const unauthResponse = await GET(unauthRequest)
    expect(unauthResponse.status).toBe(401)
    expect(mocks.callUntypedMlRpc).not.toHaveBeenCalled()

    const badParamRequest = new NextRequest(
      'http://localhost/api/ml/inference-inputs?guild=syn-guild&minMetaAttacks=10xyz'
    )
    const badParamResponse = await GET(badParamRequest)
    expect(badParamResponse.status).toBe(400)
    expect(mocks.loggerError).toHaveBeenCalledWith(
      expect.objectContaining({
        error: expect.stringContaining('Invalid positive integer')
      }),
      'ML inference inputs request failed'
    )
    expect(mocks.callUntypedMlRpc).not.toHaveBeenCalled()
  })
})

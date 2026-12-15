import { beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  fetchWithAbortTimeout: vi.fn(),
  invalidateClusterCache: vi.fn()
}))

vi.mock('@tacticus/app-core/cluster-cache', () => ({
  invalidateClusterCache: mocks.invalidateClusterCache
}))

vi.mock('@/app/lib/sync/api-client', () => ({
  fetchWithAbortTimeout: mocks.fetchWithAbortTimeout
}))

vi.mock('@/app/lib/logging', () => ({
  createComponentLogger: () => ({
    error: vi.fn(),
    warn: vi.fn(),
    info: vi.fn(),
    debug: vi.fn()
  })
}))

import { runInitialGuildSync } from '@/app/lib/onboarding/initial-guild-sync'

function mockResponse(body: unknown, ok = true, status = 200) {
  return {
    ok,
    status,
    json: vi.fn().mockResolvedValue(body)
  }
}

describe('runInitialGuildSync fallback roster transfer (lokiMappings === 0)', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('transfers roster-confirmed non-protected non-admin other-guild players, invalidates their caches, and reconciles their roles when LOKI returns 0 members', async () => {
    const existingRows = [
      {
        player_id: 'moved-coleader',
        user_id: 'user-coleader',
        guild_code: 'OLD1',
        protected: false,
        is_app_admin: false,
        is_current: true
      },
      {
        player_id: 'moved-officer-inactive',
        user_id: 'user-officer',
        guild_code: 'OLD1',
        protected: false,
        is_app_admin: false,
        is_current: false
      },
      {
        player_id: 'moved-unclaimed',
        user_id: null,
        guild_code: 'OLD1',
        protected: false,
        is_app_admin: false,
        is_current: true
      },
      {
        player_id: 'protected-player',
        user_id: 'user-protected',
        guild_code: 'OLD1',
        protected: true,
        is_app_admin: false,
        is_current: true
      },
      {
        player_id: 'app-admin-player',
        user_id: 'user-admin',
        guild_code: 'OLD1',
        protected: false,
        is_app_admin: true,
        is_current: true
      },
      {
        player_id: 'duplicate-id',
        user_id: 'user-duplicate',
        guild_code: 'OLD1',
        protected: false,
        is_app_admin: false,
        is_current: true
      }
    ]

    const upsertedFallbacks: unknown[] = []
    const roleUpdates: Array<{
      payload: Record<string, unknown>
      guildCode: string | null
      ids: string[]
    }> = []

    const supabase = {
      functions: {
        invoke: vi.fn().mockResolvedValue({
          data: { stats: { upsertedEntries: 0, lokiMappings: 0 } },
          error: null
        })
      },
      rpc: vi.fn((name: string) => {
        if (name === 'transfer_roster_confirmed_players') {
          return Promise.resolve({
            data: [
              {
                player_id: 'moved-coleader',
                from_guild_code: 'OLD1',
                cluster_code: null,
                cluster_id: null
              },
              {
                player_id: 'moved-officer-inactive',
                from_guild_code: 'OLD1',
                cluster_code: null,
                cluster_id: null
              },
              {
                player_id: 'moved-unclaimed',
                from_guild_code: 'OLD1',
                cluster_code: null,
                cluster_id: null
              }
            ],
            error: null
          })
        }
        return Promise.resolve({ data: null, error: null })
      }),
      from: vi.fn((table: string) => {
        if (table === 'guild_sync_status') {
          return {
            upsert: vi.fn().mockResolvedValue({ error: null })
          }
        }
        if (table === 'player_mapping') {
          return {
            select: vi.fn(() => ({
              in: vi.fn().mockResolvedValue({
                data: existingRows,
                error: null
              })
            })),
            upsert: vi.fn((records: unknown[]) => {
              upsertedFallbacks.push(...records)
              return Promise.resolve({ error: null })
            }),
            update: vi.fn((payload: Record<string, unknown>) => ({
              eq: vi.fn((_col: string, guildCode: string) => ({
                in: vi.fn((_idCol: string, ids: string[]) => {
                  roleUpdates.push({ payload, guildCode, ids })
                  return Promise.resolve({ error: null })
                })
              }))
            }))
          }
        }
        throw new Error(`Unexpected table: ${table}`)
      })
    }

    mocks.fetchWithAbortTimeout.mockResolvedValue(
      mockResponse({
        guild: {
          members: [
            { userId: 'moved-coleader', role: 'CO_LEADER' },
            { userId: 'moved-officer-inactive', role: 'OFFICER' },
            { userId: 'moved-unclaimed', role: 'MEMBER' },
            { userId: 'protected-player', role: 'LEADER' },
            { userId: 'app-admin-player', role: 'LEADER' },
            { userId: 'duplicate-id', role: 'OFFICER' },
            { userId: 'duplicate-id', role: 'OFFICER' },
            { userId: 'brand-new-member', role: 'MEMBER' }
          ]
        }
      })
    )

    const result = await runInitialGuildSync({
      supabase: supabase as never,
      guildCode: 'NEW1',
      apiKey: 'synthetic-key',
      reconcileRoles: true
    })

    expect(result).toEqual({
      initialSyncTriggered: true,
      playerMappingsCreated: true
    })
    expect(supabase.rpc).toHaveBeenCalledWith(
      'transfer_roster_confirmed_players',
      {
        p_target_guild_code: 'NEW1',
        p_player_ids: [
          'moved-coleader',
          'moved-officer-inactive',
          'moved-unclaimed'
        ]
      }
    )
    expect(mocks.invalidateClusterCache).toHaveBeenCalledTimes(2)
    expect(mocks.invalidateClusterCache).toHaveBeenCalledWith('user-coleader')
    expect(mocks.invalidateClusterCache).toHaveBeenCalledWith('user-officer')
    expect(mocks.invalidateClusterCache).not.toHaveBeenCalledWith('user-admin')
    expect(mocks.invalidateClusterCache).not.toHaveBeenCalledWith(
      'user-protected'
    )
    expect(upsertedFallbacks).toEqual([
      expect.objectContaining({
        player_id: 'brand-new-member',
        guild_code: 'NEW1',
        role: 'member'
      })
    ])
    expect(roleUpdates).toContainEqual(
      expect.objectContaining({
        guildCode: 'NEW1',
        ids: ['moved-coleader'],
        payload: expect.objectContaining({ role: 'leader' })
      })
    )
    expect(roleUpdates).toContainEqual(
      expect.objectContaining({
        guildCode: 'NEW1',
        ids: ['moved-officer-inactive'],
        payload: expect.objectContaining({ role: 'officer' })
      })
    )
    expect(roleUpdates).toContainEqual(
      expect.objectContaining({
        guildCode: 'NEW1',
        ids: ['moved-officer-inactive'],
        payload: expect.objectContaining({ is_current: true, is_active: true })
      })
    )
  })
})

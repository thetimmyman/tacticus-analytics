import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Database } from '@/app/lib/db'

const mocks = vi.hoisted(() => ({
  db: vi.fn(),
  requireMlScope: vi.fn(),
  requireSessionUser: vi.fn()
}))

vi.mock('@/app/lib/db', () => ({ db: mocks.db }))
vi.mock('@/app/lib/api/session-user', () => ({
  requireSessionUser: mocks.requireSessionUser
}))
vi.mock('@/app/lib/ml/require-ml-scope', () => ({
  requireMlScope: mocks.requireMlScope
}))

import {
  authorizeMlRouteScope,
  callUntypedMlRpc
} from '@/app/lib/ml/route-helpers'

describe('ML route helpers', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('rejects a missing or blank guild before opening a database client', async () => {
    await expect(authorizeMlRouteScope(undefined, null)).rejects.toMatchObject({
      statusCode: 400
    })
    await expect(authorizeMlRouteScope('   ', null)).rejects.toMatchObject({
      statusCode: 400
    })
    expect(mocks.db).not.toHaveBeenCalled()
  })

  it('normalizes guild and cluster identifiers before authorizing scope', async () => {
    const supabase = {} as Database
    mocks.db.mockResolvedValue(supabase)
    mocks.requireSessionUser.mockResolvedValue({ id: 'user-1' })
    mocks.requireMlScope.mockResolvedValue(undefined)

    await expect(
      authorizeMlRouteScope(' syn-guild ', ' syn-cluster ')
    ).resolves.toEqual({
      guildCode: 'SYN-GUILD',
      clusterCode: 'SYN-CLUSTER',
      supabase
    })
    expect(mocks.requireSessionUser).toHaveBeenCalledWith(
      supabase,
      expect.any(Function)
    )
    expect(mocks.requireMlScope).toHaveBeenCalledWith(
      supabase,
      'user-1',
      'SYN-GUILD',
      'SYN-CLUSTER'
    )

    const uuidUpper = '3F2A1B4C-5D6E-4F70-8A9B-0C1D2E3F4A5B'
    await expect(authorizeMlRouteScope(uuidUpper, '   ')).resolves.toEqual({
      guildCode: uuidUpper.toLowerCase(),
      clusterCode: null,
      supabase
    })
    expect(mocks.requireMlScope).toHaveBeenLastCalledWith(
      supabase,
      'user-1',
      uuidUpper.toLowerCase(),
      null
    )
  })

  it('binds and calls RPC methods outside the generated type surface', async () => {
    const rpc = vi.fn().mockResolvedValue({ data: [{ value: 1 }], error: null })
    const supabase = { rpc } as unknown as Database

    await expect(
      callUntypedMlRpc(supabase, 'new_rpc', { p_value: 1 })
    ).resolves.toEqual({ data: [{ value: 1 }], error: null })
    expect(rpc).toHaveBeenCalledWith('new_rpc', { p_value: 1 })
  })
})

import { describe, expect, it, vi } from 'vitest'
import type { User } from '@supabase/supabase-js'
import {
  fakeSupabase,
  fakeUser,
  PLAYER_ID,
  ADMIN_ID,
  CLIENT_ID
} from './helpers'

const findActiveBanForAuthUser = vi.fn()
vi.mock('@/app/lib/auth/user-bans', () => ({
  findActiveBanForAuthUser: (...args: unknown[]) =>
    findActiveBanForAuthUser(...args)
}))
vi.mock('@/app/lib/db', () => ({
  serviceDb: vi.fn(() => {
    throw new Error('tests pass explicit clients')
  }),
  tokenDb: vi.fn()
}))

const { verifyAppAdmin, auditAdminToolCall, MCP_ADMIN_AUDIT_ACTION } =
  await import('@/app/lib/mcp/admin')
const { defaultMcpDependencies } = await import('@/app/lib/mcp/default-deps')

describe('verifyAppAdmin', () => {
  it('reads the current mapping row and returns true only for is_app_admin=true', async () => {
    const yes = fakeSupabase(() => ({
      data: { is_app_admin: true },
      error: null
    }))
    expect(await verifyAppAdmin(ADMIN_ID, yes.client)).toBe(true)
    expect(yes.queries[0]).toMatchObject({ name: 'player_mapping' })
    expect(yes.queries[0].filters).toEqual([
      ['eq', 'user_id', ADMIN_ID],
      ['eq', 'is_current', true]
    ])

    const no = fakeSupabase(() => ({
      data: { is_app_admin: false },
      error: null
    }))
    expect(await verifyAppAdmin(PLAYER_ID, no.client)).toBe(false)
    const missing = fakeSupabase(() => ({ data: null, error: null }))
    expect(await verifyAppAdmin(PLAYER_ID, missing.client)).toBe(false)
  })

  it('throws (fails closed) when the lookup errors', async () => {
    const broken = fakeSupabase(() => ({
      data: { is_app_admin: true },
      error: { message: 'timeout' }
    }))
    await expect(verifyAppAdmin(ADMIN_ID, broken.client)).rejects.toThrow(
      /verify app-admin/u
    )
  })
})

describe('auditAdminToolCall', () => {
  const entry = {
    userId: ADMIN_ID,
    clientId: CLIENT_ID,
    tool: 'admin_list_guilds',
    args: { limit: 5 },
    userAgent: 'synthetic-agent/1.0'
  }

  it('inserts one audit_logs row', async () => {
    const insert = vi.fn(() => Promise.resolve({ error: null }))
    const client = { from: vi.fn(() => ({ insert })) }
    await auditAdminToolCall(entry, client as never)
    expect(client.from).toHaveBeenCalledWith('audit_logs')
    expect(insert).toHaveBeenCalledWith({
      user_id: ADMIN_ID,
      action: MCP_ADMIN_AUDIT_ACTION,
      details: {
        tool: 'admin_list_guilds',
        client_id: CLIENT_ID,
        args: { limit: 5 }
      },
      user_agent: 'synthetic-agent/1.0'
    })
  })

  it('throws when the insert fails', async () => {
    const client = {
      from: () => ({
        insert: () => Promise.resolve({ error: { message: 'denied' } })
      })
    }
    await expect(auditAdminToolCall(entry, client as never)).rejects.toThrow(
      /audit/u
    )
  })
})

describe('default ban check wiring', () => {
  const user: User = fakeUser(PLAYER_ID)

  it('uses the shared ban ledger and rejects a banned user with 403', async () => {
    findActiveBanForAuthUser.mockResolvedValueOnce({ id: 'ban-1' })
    await expect(
      defaultMcpDependencies.assertUnbanned(user)
    ).rejects.toMatchObject({ statusCode: 403 })
    expect(findActiveBanForAuthUser).toHaveBeenCalledWith(user)
  })

  it('passes an unbanned user', async () => {
    findActiveBanForAuthUser.mockResolvedValueOnce(null)
    await expect(
      defaultMcpDependencies.assertUnbanned(user)
    ).resolves.toBeUndefined()
  })

  it('propagates lookup failures so the endpoint fails closed', async () => {
    findActiveBanForAuthUser.mockRejectedValueOnce(
      new Error('Unable to verify account access')
    )
    await expect(
      defaultMcpDependencies.assertUnbanned(user)
    ).rejects.not.toMatchObject({ statusCode: 403 })
  })
})

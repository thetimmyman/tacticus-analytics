import { beforeEach, expect, it, vi } from 'vitest'
import type { TypedSupabaseClient } from '@tacticus/app-core/types'
import { sendSeasonReminders } from '@/app/lib/season-recap/reminders'

const post = vi.hoisted(() => vi.fn())
vi.mock('@/app/lib/discord/webhook-service', async (original) => ({
  ...(await original<object>()),
  postToWebhook: post,
  logDiscordWebhookDelivery: vi.fn()
}))
vi.mock('@/app/lib/webhooks/webhook-url-lookup', () => ({
  loadWebhookUrlById: async () => 'mock-url'
}))

const end = Date.UTC(2099, 0, 1)
function fixture(role: string | null, ends = end) {
  const rpc = vi
    .fn()
    .mockResolvedValueOnce({
      data: [
        {
          season_id: 42,
          guild_code: 'EXAMPLE',
          webhook_id: 'example',
          ends_at: new Date(ends).toISOString(),
          role_id: role,
          thread_id: null
        }
      ]
    })
    .mockResolvedValue({ data: [] })
  const query = {
    update: vi.fn().mockReturnThis(),
    eq: vi.fn().mockReturnThis()
  }
  const db = { rpc, from: () => query } as unknown as TypedSupabaseClient
  return { db, query }
}
beforeEach(() => {
  post.mockReset().mockResolvedValue({ ok: true })
})
it('only pings the configured role and shows the deadline in local time', async () => {
  const role = '12345678901234567'
  expect(await sendSeasonReminders(fixture(role).db)).toEqual({
    posted: 1,
    failed: 0
  })
  expect(post).toHaveBeenCalledWith(
    'mock-url',
    {
      content: expect.stringContaining(
        '<@&' +
          role +
          '> **Guild Raid season 42: new battles close <t:' +
          end / 1000 +
          ':R>** (<t:' +
          end / 1000 +
          ':f>)'
      ),
      allowed_mentions: { parse: [], roles: [role] }
    },
    expect.objectContaining({ retries: 0, queueOnCircuitOpen: false })
  )
})
it('does not mention anyone without a role', async () => {
  await sendSeasonReminders(fixture(null).db)
  expect(post.mock.calls[0][1].allowed_mentions).toEqual({
    parse: [],
    roles: []
  })
})
it('skips expired claims', async () => {
  await sendSeasonReminders(fixture(null, 0).db)
  expect(post).not.toHaveBeenCalled()
})
it('allows another sweep after rate limiting but not an ambiguous timeout', async () => {
  for (const status of [429, null]) {
    const { db, query } = fixture(null)
    post.mockResolvedValueOnce({ ok: false, status, attempts: 1 })
    expect((await sendSeasonReminders(db)).failed).toBe(1)
    expect(query.update).toHaveBeenCalledTimes(status ? 1 : 0)
  }
})

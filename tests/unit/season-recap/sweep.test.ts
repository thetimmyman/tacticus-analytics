import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { TypedSupabaseClient } from '@tacticus/app-core/types'

const mocks = vi.hoisted(() => ({
  post: vi.fn(),
  url: vi.fn(),
  guild: vi.fn(),
  cluster: vi.fn()
}))
vi.mock('@/app/lib/discord/webhook-service', () => ({
  postToWebhook: mocks.post,
  logDiscordWebhookDelivery: vi.fn()
}))
vi.mock('@/app/lib/webhooks/webhook-url-lookup', () => ({
  loadWebhookUrlById: mocks.url
}))
vi.mock('@/app/lib/season-recap/recap', () => ({
  guildRecap: mocks.guild,
  clusterRecap: mocks.cluster
}))
vi.mock('@/app/lib/utils/async-timeout', () => ({ sleep: async () => {} }))

import { sendSeasonRecaps } from '@/app/lib/season-recap/sweep'

const claim = (over: Record<string, unknown> = {}) => ({
  post_id: 'post-1',
  season_id: 42,
  guild_code: 'SAMPLE',
  cluster_id: null,
  webhook_id: 'hook-1',
  thread_id: null,
  attempt: 1,
  ...over
})

function database(claims: unknown[], failures = 0) {
  const updates: { change: Record<string, unknown>; id: string }[] = []
  let left = failures
  const db = {
    rpc: vi.fn(async () => ({ data: claims.splice(0, 1), error: null })),
    from: () => ({
      update: (change: Record<string, unknown>) => ({
        eq: async (_: string, id: string) => {
          if (left-- > 0) return { error: new Error('connection lost') }
          updates.push({ change, id })
          return { error: null }
        }
      })
    })
  }
  return { db: db as unknown as TypedSupabaseClient, updates }
}
const recap = { payload: { content: 'recap' }, files: [] }

beforeEach(() => {
  vi.resetAllMocks()
  mocks.url.mockResolvedValue('https://discord.com/api/webhooks/1/token')
  mocks.guild.mockResolvedValue(recap)
  mocks.cluster.mockResolvedValue(recap)
  mocks.post.mockResolvedValue({ ok: true, status: 200, attempts: 1 })
})

describe('sendSeasonRecaps', () => {
  it('posts each due recap once and records it', async () => {
    const { db, updates } = database([
      claim({ thread_id: '77' }),
      claim({ post_id: 'post-2', guild_code: null, cluster_id: 'cluster-1' })
    ])
    expect(await sendSeasonRecaps(db)).toEqual({
      posted: 2,
      empty: 0,
      rejected: 0,
      failed: 0
    })
    expect(mocks.guild).toHaveBeenCalledWith(db, 'SAMPLE', 42, true)
    expect(mocks.cluster).toHaveBeenCalledWith(db, 'cluster-1', 42, true)
    expect(mocks.post).toHaveBeenCalledTimes(2)
    expect(mocks.post.mock.calls[0]![2]).toMatchObject({
      threadId: '77',
      retries: 0,
      queueOnCircuitOpen: false
    })
    expect(updates.map(({ id, change }) => [id, change.outcome])).toEqual([
      ['post-1', 'posted'],
      ['post-2', 'posted']
    ])
  })

  it('finishes quietly when the guild has nothing to report', async () => {
    mocks.guild.mockResolvedValue(null)
    const { db, updates } = database([claim()])
    expect((await sendSeasonRecaps(db)).empty).toBe(1)
    expect(mocks.post).not.toHaveBeenCalled()
    expect(updates[0]!.change.outcome).toBe('empty')
  })

  it.each([
    ['a deleted webhook', { ok: false, status: 404, attempts: 1 }],
    [
      'an unusable address',
      {
        ok: false,
        status: null,
        attempts: 0,
        error: { type: 'invalid_webhook', message: 'Invalid' }
      }
    ]
  ])('stops trying %s', async (_, result) => {
    mocks.post.mockResolvedValue(result)
    const { db, updates } = database([claim()])
    expect((await sendSeasonRecaps(db)).rejected).toBe(1)
    expect(updates[0]!.change.outcome).toBe('rejected')
  })

  it('leaves a failed post open for a later run and carries on', async () => {
    mocks.post.mockRejectedValueOnce(new Error('Discord webhook failed'))
    const { db, updates } = database([claim(), claim({ post_id: 'post-2' })])
    expect(await sendSeasonRecaps(db)).toMatchObject({ posted: 1, failed: 1 })
    expect(updates[0]!.change).toEqual({ last_error: 'Discord webhook failed' })
  })

  it('drops the images after two failed attempts', async () => {
    const { db } = database([claim({ attempt: 3 })])
    await sendSeasonRecaps(db)
    expect(mocks.guild).toHaveBeenCalledWith(db, 'SAMPLE', 42, false)
  })

  it('retries the record, so a sent recap is not sent again', async () => {
    const { db, updates } = database([claim()], 2)
    expect((await sendSeasonRecaps(db)).posted).toBe(1)
    expect(mocks.post).toHaveBeenCalledTimes(1)
    expect(updates[0]!.change.outcome).toBe('posted')
  })

  it('stops claiming when its time is used up', async () => {
    const { db } = database([claim()])
    await sendSeasonRecaps(db, 0)
    expect(db.rpc).not.toHaveBeenCalled()
  })
})

import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  WebhookRateLimiter,
  postToWebhook
} from '@/app/lib/discord/webhook-service'
import type { DiscordWebhookPayload } from '@/app/lib/discord/types'
import { getSharedFetch } from '@/app/lib/network/undici-agent'

const createMockResponse = (
  status: number,
  body = '',
  headers: Record<string, string> = {}
) => ({
  ok: status >= 200 && status < 300,
  status,
  headers: {
    get: (key: string) => headers[key.toLowerCase()] ?? null
  },
  text: async () => body,
  json: async () => JSON.parse(body || '{}')
})

afterEach(() => {
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

describe('WebhookRateLimiter', () => {
  it('waits for token refill when capacity is exhausted', async () => {
    vi.useFakeTimers()
    const limiter = new WebhookRateLimiter({
      requestsPerMinute: 60,
      burstLimit: 1
    })

    await limiter.waitForSlot('test')

    let resolved = false
    const pending = limiter.waitForSlot('test').then(() => {
      resolved = true
    })

    await Promise.resolve()
    expect(resolved).toBe(false)

    await vi.advanceTimersByTimeAsync(1000)
    await pending

    expect(resolved).toBe(true)
  })
})

describe('postToWebhook', () => {
  const payload: DiscordWebhookPayload = { content: 'hello' }
  const webhookUrl = 'https://discord.com/api/webhooks/123/token'

  it('rejects invalid webhook URLs before posting', async () => {
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)

    const result = await postToWebhook('not-a-webhook', payload, {
      rateLimit: false
    })

    expect(result.ok).toBe(false)
    expect(result.error?.type).toBe('invalid_webhook')
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('uploads files as multipart with the message beside them', async () => {
    const fetchMock = vi.fn().mockResolvedValue(createMockResponse(204))
    vi.stubGlobal('fetch', fetchMock)
    const data = new Blob(['png'], { type: 'image/png' })

    const result = await postToWebhook(webhookUrl, payload, {
      rateLimit: false,
      files: [{ name: 'awards.png', data, description: 'Season awards' }]
    })

    expect(result.ok).toBe(true)
    const init = fetchMock.mock.calls[0]![1] as RequestInit
    // fetch must choose the multipart boundary itself.
    expect(init.headers).toBeUndefined()
    const body = init.body as FormData
    expect(JSON.parse(String(body.get('payload_json')))).toEqual({
      content: 'hello',
      attachments: [
        { id: 0, filename: 'awards.png', description: 'Season awards' }
      ]
    })
    expect((body.get('files[0]') as File).name).toBe('awards.png')
  })

  it('delivers files intact through the fetch the server runs with', async () => {
    let received: FormData | undefined
    const discord = createServer(async (request, response) => {
      const chunks: Buffer[] = []
      for await (const chunk of request) chunks.push(chunk as Buffer)
      const type = request.headers['content-type'] ?? ''
      received = await new Response(new Uint8Array(Buffer.concat(chunks)), {
        headers: { 'content-type': type }
      })
        .formData()
        .catch(() => undefined)
      response.writeHead(received ? 204 : 400).end()
    })
    await new Promise<void>((done) => discord.listen(0, '127.0.0.1', done))
    const { port } = discord.address() as AddressInfo
    vi.stubGlobal('fetch', (_: string, init: RequestInit) =>
      getSharedFetch()(`http://127.0.0.1:${port}`, init)
    )
    const bytes = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0, 255, 128])
    try {
      const result = await postToWebhook(webhookUrl, payload, {
        rateLimit: false,
        retries: 0,
        files: [{ name: 'awards.png', data: new Blob([bytes]) }]
      })
      expect(result.ok).toBe(true)
    } finally {
      discord.close()
    }
    expect(JSON.parse(String(received!.get('payload_json')))).toMatchObject(
      payload
    )
    const file = received!.get('files[0]') as File
    expect(new Uint8Array(await file.arrayBuffer())).toEqual(bytes)
  })

  it('retries on server errors and logs delivered role mentions', async () => {
    vi.useFakeTimers()
    const roleId = '123456789012345678'
    const rolePayload: DiscordWebhookPayload = {
      content: `<@&${roleId}>`,
      allowed_mentions: { roles: [roleId] }
    }

    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(createMockResponse(500, 'server error'))
      .mockResolvedValueOnce(createMockResponse(204))
    vi.stubGlobal('fetch', fetchMock)

    const logDelivery = vi.fn().mockResolvedValue(undefined)

    const resultPromise = postToWebhook(webhookUrl, rolePayload, {
      rateLimit: false,
      retries: 1,
      retryDelayMs: 10,
      guildCode: 'EOT',
      webhookType: 'leaderboard',
      logDelivery
    })

    await vi.runAllTimersAsync()
    const result = await resultPromise

    expect(result.ok).toBe(true)
    expect(fetchMock).toHaveBeenCalledTimes(2)
    expect(logDelivery).toHaveBeenCalledWith(
      expect.objectContaining({
        mentionedRoles: [roleId],
        status: 'delivered',
        retryCount: 1
      })
    )
  })

  it('does not attach role mentions to a failed delivery row', async () => {
    const roleId = '123456789012345678'
    const rolePayload: DiscordWebhookPayload = {
      content: `<@&${roleId}>`,
      allowed_mentions: { roles: [roleId] }
    }
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(createMockResponse(500, 'server error'))
    )
    const logDelivery = vi.fn().mockResolvedValue(undefined)

    await expect(
      postToWebhook(webhookUrl, rolePayload, {
        rateLimit: false,
        retries: 0,
        guildCode: 'EOT',
        webhookType: 'herald',
        logDelivery
      })
    ).rejects.toThrow('Discord webhook failed: server error')
    expect(logDelivery).toHaveBeenCalledWith(
      expect.objectContaining({
        mentionedRoles: undefined,
        status: 'failed'
      })
    )
  })

  it('does not infer a ping when allowed mentions suppress role text', async () => {
    const roleId = '123456789012345678'
    const textOnlyPayload: DiscordWebhookPayload = {
      content: `<@&${roleId}>`,
      allowed_mentions: { parse: [] }
    }
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(createMockResponse(204)))
    const logDelivery = vi.fn().mockResolvedValue(undefined)

    await postToWebhook(webhookUrl, textOnlyPayload, {
      rateLimit: false,
      retries: 0,
      guildCode: 'EOT',
      webhookType: 'herald',
      logDelivery
    })

    expect(logDelivery).toHaveBeenCalledWith(
      expect.objectContaining({ mentionedRoles: undefined })
    )
  })

  it('captures rate limit responses', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(createMockResponse(429, '{"retry_after":1}'))
    vi.stubGlobal('fetch', fetchMock)

    const result = await postToWebhook(webhookUrl, payload, {
      rateLimit: false,
      retries: 0
    })

    expect(result.ok).toBe(false)
    expect(result.error?.type).toBe('rate_limited')
    expect(result.error?.retryAfter).toBe(1)
  })
})

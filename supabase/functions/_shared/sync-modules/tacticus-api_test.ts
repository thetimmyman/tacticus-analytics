import { deepStrictEqual as assertEquals } from 'node:assert'
import {
  callTacticusApi,
  fetchGuildMembersViaTacticus
} from './tacticus-api.ts'

const logger = { debug: () => {}, warn: () => {}, info: () => {} }
const config = {
  baseUrl: 'https://provider.invalid/api/v1',
  maxRetries: 0,
  membersEndpointEnabled: true
}
const timeouts = {
  createSignal: () => AbortSignal.timeout(1000),
  getTimeout: () => 1000,
  canStartOperation: () => true
}
const retryingTimeouts = {
  ...timeouts,
  getMetrics: () => ({ remaining: 60000 })
}

Deno.test(
  'unconfigured member endpoint makes no provider request',
  async () => {
    const originalFetch = globalThis.fetch
    let calls = 0
    globalThis.fetch = () => {
      calls++
      return Promise.resolve(
        Response.json({ members: [{ id: 'synthetic-member' }] })
      )
    }
    try {
      const result = await fetchGuildMembersViaTacticus(
        'synthetic-key',
        'synthetic-guild',
        'TEST',
        timeouts,
        { baseUrl: config.baseUrl, maxRetries: 0 },
        logger
      )
      assertEquals(result.success, false)
      assertEquals(result.memberIds, [])
      assertEquals(result.members, [])
      assertEquals(calls, 0)
    } finally {
      globalThis.fetch = originalFetch
    }
  }
)

Deno.test(
  'optional member failures do not suppress healthy guild and raid requests',
  async () => {
    const originalFetch = globalThis.fetch
    const paths: string[] = []
    globalThis.fetch = (input) => {
      const path = new URL(String(input)).pathname
      paths.push(path)
      return Promise.resolve(
        path.endsWith('/members')
          ? new Response(null, { status: 500 })
          : Response.json({ guild: {}, entries: [] })
      )
    }
    try {
      for (let i = 0; i < 2; i++) {
        const members = await fetchGuildMembersViaTacticus(
          'synthetic-key',
          'synthetic-guild',
          'TEST',
          timeouts,
          config,
          logger
        )
        assertEquals(members.success, false)
      }
      for (const endpoint of ['/guild', '/guildRaid']) {
        const result = await callTacticusApi(
          endpoint,
          'synthetic-key',
          'TEST',
          timeouts,
          config,
          logger
        )
        assertEquals(result.success, true)
      }
      // The optional endpoint still opens its own breaker and stops dispatching.
      const members = await fetchGuildMembersViaTacticus(
        'synthetic-key',
        'synthetic-guild',
        'TEST',
        timeouts,
        config,
        logger
      )
      assertEquals(members.error, 'Circuit breaker is OPEN')
      assertEquals(paths, [
        '/api/v1/guild/synthetic-guild/members',
        '/api/v1/guild/synthetic-guild/members',
        '/api/v1/guild',
        '/api/v1/guildRaid'
      ])
    } finally {
      globalThis.fetch = originalFetch
    }
  }
)

for (const status of [429, 401, 403, 404]) {
  Deno.test(`a ${status} from the provider is never retried`, async () => {
    const originalFetch = globalThis.fetch
    let calls = 0
    globalThis.fetch = () => {
      calls++
      return Promise.resolve(
        new Response('synthetic error body', {
          status,
          headers: { 'retry-after': '120' }
        })
      )
    }
    try {
      const result = await callTacticusApi(
        '/guildRaid',
        'synthetic-key',
        'TEST',
        retryingTimeouts,
        { ...config, maxRetries: 2 },
        logger
      )
      assertEquals(calls, 1)
      assertEquals(result.success, false)
      assertEquals(result.retryAfterSeconds, status === 429 ? 120 : undefined)
      assertEquals(
        result.isApiKeyError ?? false,
        status === 401 || status === 403
      )
    } finally {
      globalThis.fetch = originalFetch
    }
  })
}

Deno.test('a brief provider outage is still retried', async () => {
  const originalFetch = globalThis.fetch
  let calls = 0
  globalThis.fetch = () => {
    calls++
    return Promise.resolve(
      calls === 1
        ? new Response(null, { status: 500 })
        : Response.json({ entries: [] })
    )
  }
  try {
    const result = await callTacticusApi(
      '/guildRaid',
      'synthetic-key',
      'TEST',
      retryingTimeouts,
      { ...config, maxRetries: 2 },
      logger
    )
    assertEquals(result.success, true)
    assertEquals(calls, 2)
  } finally {
    globalThis.fetch = originalFetch
  }
})

Deno.test(
  'repeated raid failures still stop dispatching essential requests',
  async () => {
    const originalFetch = globalThis.fetch
    let calls = 0
    globalThis.fetch = () => {
      calls++
      return Promise.resolve(new Response(null, { status: 503 }))
    }
    try {
      for (let i = 0; i < 2; i++) {
        const result = await callTacticusApi(
          '/guildRaid',
          'synthetic-key',
          'TEST',
          timeouts,
          config,
          logger
        )
        assertEquals(result.success, false)
      }
      const blocked = await callTacticusApi(
        '/guildRaid',
        'synthetic-key',
        'TEST',
        timeouts,
        config,
        logger
      )
      assertEquals(blocked.error, 'Circuit breaker is OPEN')
      assertEquals(calls, 2)
    } finally {
      globalThis.fetch = originalFetch
    }
  }
)

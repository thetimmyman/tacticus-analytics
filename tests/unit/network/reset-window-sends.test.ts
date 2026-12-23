import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { validateApiKeyWithTacticus } from '@tacticus/app-core/api-key-validation'
import { addInfrastructureAlert } from '@tacticus/app-core/daily-alert-summary'
import {
  detectCurrentGuildRaidSeason,
  discoverGuildData
} from '@/app/lib/api/guild-config-probe'
import { fetchGuildProbeWithRetry } from '@/app/lib/api/guild-probe-client'
import { TacticusAPIClient } from '@/app/lib/api/tacticus-client'
import { runExternalApiHealthChecks } from '@/app/lib/health/external-api-health'
import { LokiClient } from '@/app/lib/loki/client'
import { discoverLatestHash } from '@/app/lib/loki/global-config-refresh'
import { useOutboundKillSwitchReader } from '@/app/lib/network/outbound-kill-switch'
import {
  captureProviderMetrics,
  providerFetch,
  withProviderOperation
} from '@/app/lib/network/provider-metrics'
import { runInitialGuildSync } from '@/app/lib/onboarding/initial-guild-sync'
import { fetchGuildMembersViaTacticus } from '@/app/lib/sync/tacticus-api'
import { fetchTacticusApi } from '@/app/lib/sync/tacticus-api-client'
import { WORKER_CONFIG } from '@/app/lib/sync/worker-types'
import {
  ProviderAdmissionError,
  ProviderResetWindowError,
  type ProviderOperation
} from '@/supabase/functions/_shared/provider-admission'
import { RESET_WINDOW_CASES } from '@/supabase/functions/_shared/provider-reset-window-fixture'

vi.unmock('@/supabase/functions/_shared/provider-reset-window')
vi.mock('@tacticus/app-core/daily-alert-summary', () => ({
  addInfrastructureAlert: vi.fn()
}))

/** Nothing here reaches a network: every request ends in this counting fake. */
const AUTHORITY = 'authority.example.invalid'
const API_BASE = 'https://api.tacticusgame.com/api/v1'
const PLAYER_URL = `${API_BASE}/player`
const PROVIDER_URLS = [
  PLAYER_URL,
  'https://api-live.loki.snowprintstudios.com/synthetic',
  'https://cdn.loki.snowprintstudios.com/synthetic',
  'https://websocket-live.loki.snowprintstudios.com/synthetic'
]
const MINUTE = 60_000
const OPENS = Date.parse('2026-12-22T23:55:00Z')
const MIDNIGHT = Date.parse('2026-12-23T00:00:00Z')
const ENDS = Date.parse('2026-12-23T00:05:00Z')

let sends: string[]
let control: Array<{ operation: string; body: Record<string, unknown> }>
let answer: (init?: RequestInit) => Response | Promise<Response>
let onDispatchGrant: () => void

/** A body that sends nothing and ends only when its request is aborted. */
function endlessBody(
  init: RequestInit | undefined,
  onEnd: () => void
): Response {
  const signal = init?.signal
  if (!signal) throw new Error('Expected a request with a time limit')
  return new Response(
    new ReadableStream({
      start(body) {
        signal.addEventListener('abort', () => {
          onEnd()
          body.error(signal.reason)
        })
      }
    })
  )
}

type FirstSync = Parameters<typeof runInitialGuildSync>[0]

/** The first sync, with a database and an edge function that answer at once. */
function readGuildRoles() {
  const supabase = {
    from: () => ({ upsert: async () => ({ error: null }) }),
    functions: { invoke: async () => ({ data: null, error: null }) }
  }
  return runInitialGuildSync({
    supabase: supabase as unknown as FirstSync['supabase'],
    guildCode: 'SYNTH',
    apiKey: 'synthetic-key',
    reconcileRoles: true
  })
}

function authorityReply(operation: string, attemptId: unknown): Response {
  if (operation === 'dispatch') onDispatchGrant()
  if (operation !== 'reserve' && operation !== 'dispatch')
    return Response.json({ status: 'continue' })
  return Response.json({
    status: operation === 'reserve' ? 'reserved' : 'dispatch',
    attemptId,
    timeoutMs: 500,
    [operation === 'reserve' ? 'claimUntil' : 'deadline']: new Date(
      Date.now() + 2000
    ).toISOString()
  })
}

beforeEach(() => {
  sends = []
  control = []
  answer = () => new Response(null, { status: 204 })
  onDispatchGrant = () => undefined
  vi.stubEnv('PROVIDER_ADMISSION_MODE', 'off')
  vi.stubEnv('PROVIDER_RESET_WINDOW_UTC', '')
  useOutboundKillSwitchReader(async () => 'public')
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = new URL(input instanceof Request ? input.url : String(input))
      if (url.hostname === AUTHORITY) {
        const operation = url.pathname.split('/').at(-1) ?? ''
        const body = JSON.parse(String(init?.body))
        control.push({ operation, body })
        return authorityReply(operation, body.attemptId)
      }
      if (/discord|resend/u.test(url.hostname)) return Response.json({})
      sends.push(new Date().toISOString())
      return answer(init)
    })
  )
})

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
  vi.clearAllMocks()
  useOutboundKillSwitchReader(null)
})

describe('the shared transport', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] })
  })

  it('sends nothing in any second of the window and works on both sides of it', async () => {
    // These carry no limit of their own, so only the window itself stops them.
    vi.setSystemTime(OPENS - 1)
    for (const url of PROVIDER_URLS) await providerFetch(url)
    expect(sends).toHaveLength(PROVIDER_URLS.length)

    sends = []
    for (let now = OPENS; now < ENDS; now += 1000) {
      vi.setSystemTime(now)
      for (const url of PROVIDER_URLS)
        await expect(providerFetch(url)).rejects.toBeInstanceOf(
          ProviderResetWindowError
        )
    }
    expect(sends).toEqual([])

    vi.setSystemTime(ENDS)
    for (const url of PROVIDER_URLS) await providerFetch(url)
    expect(sends).toHaveLength(PROVIDER_URLS.length)
  })

  it('makes no exception for a purpose, a trigger or a retry', async () => {
    vi.setSystemTime('2026-12-23T00:00:00Z')
    const operations = (['scheduled', 'user', 'admin'] as const).flatMap(
      (trigger) =>
        [
          'guild-sync',
          'guild-war-sync',
          'roster-fetch',
          'game-config-refresh',
          'credential-check',
          'session-connect',
          'token-refresh',
          'health-check'
        ].map((purpose): ProviderOperation => ({
          purpose,
          trigger,
          timeoutMs: 100
        }))
    )
    for (const operation of operations)
      for (const isRetry of [false, true])
        await expect(
          withProviderOperation(operation, () =>
            providerFetch(PLAYER_URL, {}, isRetry)
          )
        ).rejects.toBeInstanceOf(ProviderResetWindowError)
    expect(sends).toEqual([])
  })

  it('leaves requests to other hosts alone', async () => {
    vi.setSystemTime('2026-12-23T00:00:00Z')
    await providerFetch('https://local.example.invalid/health')
    expect(sends).toHaveLength(1)
  })

  it('checks again after a slow step that ends inside the window', async () => {
    vi.setSystemTime(OPENS - 1)
    useOutboundKillSwitchReader(async () => {
      vi.setSystemTime(OPENS)
      return 'public'
    })
    await expect(providerFetch(PLAYER_URL)).rejects.toBeInstanceOf(
      ProviderResetWindowError
    )
    expect(sends).toEqual([])
  })

  it('counts a refusal as no request, no error and no retry', async () => {
    vi.setSystemTime('2026-12-23T00:00:00Z')
    const { metrics } = await captureProviderMetrics(() =>
      providerFetch(PLAYER_URL).catch(() => undefined)
    )
    expect(metrics).toEqual({ api_calls: 0, api_errors: 0, api_retry_count: 0 })
  })

  it('refuses every read of the public API client instead of blaming the key', async () => {
    vi.setSystemTime('2026-12-23T00:00:00Z')
    const client = new TacticusAPIClient()
    const reads = [
      () => client.getPlayerResult('synthetic-key'),
      () => client.getPlayerWithRetry('synthetic-key'),
      () => client.getGuild('synthetic-key'),
      () => client.getCurrentGuildRaid('synthetic-key'),
      () => client.getGuildRaidBySeason('synthetic-key', 1)
    ]
    for (const read of reads)
      await expect(read()).rejects.toBeInstanceOf(ProviderResetWindowError)
    expect(sends).toEqual([])
  })

  // Each limit covers the response body, so it really ends the request.
  it.each<[string, number, () => Promise<unknown>]>([
    [
      'player read',
      20_000,
      () => new TacticusAPIClient().getPlayerResult('synthetic-key')
    ],
    [
      'guild read',
      15_000,
      () => new TacticusAPIClient().getGuild('synthetic-key')
    ],
    [
      'raid read',
      20_000,
      () => new TacticusAPIClient().getCurrentGuildRaid('synthetic-key')
    ],
    [
      'sync worker read',
      WORKER_CONFIG.apiTimeout,
      () => fetchTacticusApi('/guild', 'synthetic-key', 'SYNTH')
    ],
    [
      'game session check',
      5_000,
      () =>
        new LokiClient(
          { userId: 'synthetic-user', clientSecret: 'synthetic-secret' },
          { requestTimeoutMs: 5_000, retryAttempts: 0 }
        ).refreshSession()
    ]
  ])(
    'starts a %s only if its own limit ends before the window',
    async (_name, limitMs, read) => {
      answer = () => Response.json({})
      vi.setSystemTime(OPENS - limitMs)
      await expect(read()).rejects.toBeInstanceOf(ProviderResetWindowError)
      expect(sends).toEqual([])

      vi.setSystemTime(OPENS - limitMs - 1)
      await read().catch(() => undefined)
      expect(sends).toHaveLength(1)
    }
  )

  it.each(RESET_WINDOW_CASES)(
    'sends nothing at midnight when PROVIDER_RESET_WINDOW_UTC is %s',
    async (_name, setting, before, after) => {
      vi.stubEnv('PROVIDER_RESET_WINDOW_UTC', setting)
      const opens = MIDNIGHT - before * MINUTE
      const ends = MIDNIGHT + after * MINUTE
      for (const now of [opens, OPENS, MIDNIGHT, ENDS - 1, ends - 1]) {
        vi.setSystemTime(now)
        await expect(providerFetch(PLAYER_URL)).rejects.toBeInstanceOf(
          ProviderResetWindowError
        )
      }
      expect(sends).toEqual([])

      for (const now of [opens - 1, ends, MIDNIGHT + 720 * MINUTE]) {
        vi.setSystemTime(now)
        await providerFetch(PLAYER_URL)
      }
      expect(sends).toHaveLength(3)
    }
  )

  it('sends nothing while the clock gives no time', async () => {
    const clock = vi.spyOn(Date, 'now').mockReturnValue(Number.NaN)
    const refusal = await providerFetch(PLAYER_URL).catch((error) => error)
    clock.mockRestore()
    expect(refusal).toBeInstanceOf(ProviderAdmissionError)
    expect(refusal).not.toBeInstanceOf(ProviderResetWindowError)
    expect(sends).toEqual([])
  })
})

describe('enforced admission', () => {
  const send = () =>
    providerFetch(
      PLAYER_URL,
      { headers: { 'x-api-key': 'synthetic-key' } },
      false,
      { purpose: 'roster-fetch', trigger: 'user', timeoutMs: 500 }
    )

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.stubEnv('PROVIDER_ADMISSION_MODE', 'enforce')
    vi.stubEnv('PROVIDER_ADMISSION_ORIGIN', `http://${AUTHORITY}`)
    vi.stubEnv('PROVIDER_ADMISSION_TOKEN', 'synthetic-token')
    vi.stubEnv('PROVIDER_ACCOUNT_LABEL_KEY', 'K'.repeat(32))
  })

  it('takes nothing from the shared budget during the window', async () => {
    vi.setSystemTime('2026-12-23T00:00:00Z')
    await expect(send()).rejects.toBeInstanceOf(ProviderResetWindowError)
    expect(control).toEqual([])
    expect(sends).toEqual([])
  })

  it('sends at 23:54:59 when its enforced limit ends before the window', async () => {
    vi.setSystemTime('2026-12-22T23:54:59Z')
    expect((await send()).status).toBe(204)
    expect(sends).toEqual(['2026-12-22T23:54:59.000Z'])
  })

  it('gives the permit back when it arrives too late to use', async () => {
    vi.setSystemTime('2026-12-22T23:54:59Z')
    onDispatchGrant = () => vi.setSystemTime('2026-12-22T23:54:59.600Z')
    await expect(send()).rejects.toBeInstanceOf(ProviderResetWindowError)
    expect(sends).toEqual([])
    const outcome = control.find(({ operation }) => operation === 'outcome')
    expect(outcome?.body).toMatchObject({ settled: true })
  })
})

describe('documented guild lookups', () => {
  const NOON = Date.parse('2026-12-22T12:00:00Z')
  const lookups: Array<[string, number, () => Promise<unknown>]> = [
    [
      'guild key test',
      30_000,
      () => fetchGuildProbeWithRetry(`${API_BASE}/guild`, {})
    ],
    ['guild lookup', 30_000, () => discoverGuildData('synthetic-key')],
    [
      'raid season lookup',
      30_000,
      () => detectCurrentGuildRaidSeason('synthetic-key')
    ],
    ['guild role lookup', 30_000, readGuildRoles],
    [
      'guild roster read',
      15_000,
      () =>
        fetchGuildMembersViaTacticus(
          'synthetic-key',
          'synthetic-guild',
          'SYNTH'
        )
    ]
  ]
  const retried = lookups.filter(([name]) => /key test|roster/u.test(name))

  /** Lets every pending wait pass, then returns the value or the error. */
  const settle = async (read: () => Promise<unknown>): Promise<unknown> => {
    const outcome = read().catch((error: unknown) => error)
    await vi.runAllTimersAsync()
    return outcome
  }

  beforeEach(() => {
    vi.useFakeTimers()
  })

  it.each(lookups)(
    'start a %s only if its whole limit ends before the window',
    async (_name, limitMs, read) => {
      answer = () => Response.json({})
      for (const start of [OPENS - limitMs, OPENS - 500]) {
        vi.setSystemTime(start)
        await settle(read)
        expect(sends).toEqual([])
      }

      vi.setSystemTime(OPENS - limitMs - 1)
      await settle(read)
      expect(sends).toEqual([new Date(OPENS - limitMs - 1).toISOString()])
    }
  )

  it.each(lookups)(
    'give a %s one limit for slow headers and a slow body together',
    async (_name, limitMs, read) => {
      const ended: number[] = []
      answer = async (init) => {
        await new Promise((resolve) => setTimeout(resolve, (limitMs * 2) / 3))
        return endlessBody(init, () => ended.push(Date.now()))
      }
      vi.setSystemTime(NOON)
      await settle(read)
      expect(ended).toEqual([NOON + limitMs])
      expect(sends).toHaveLength(1)
    }
  )

  it.each(retried)(
    'refuse the retry of a %s that would come too late',
    async (_name, limitMs, read) => {
      answer = () => {
        throw new TypeError('fetch failed')
      }
      vi.setSystemTime(OPENS - limitMs - 1)
      await settle(read)
      expect(sends).toEqual([new Date(OPENS - limitMs - 1).toISOString()])
    }
  )

  it('tell a refusal apart from an answer about the key or guild', async () => {
    vi.setSystemTime(OPENS - 30_000)
    for (const read of [
      () => fetchGuildProbeWithRetry(`${API_BASE}/guild`, {}),
      () => discoverGuildData('synthetic-key')
    ])
      expect(await settle(read)).toBeInstanceOf(ProviderResetWindowError)
    expect(sends).toEqual([])
  })
})

describe('senders with their own retry loop', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })

  it('stops a game config check whose retry would come too late', async () => {
    vi.setSystemTime('2026-12-22T23:54:59.900Z')
    answer = () => {
      throw new TypeError('fetch failed')
    }
    const refused = expect(
      discoverLatestHash('synthetic-user', 'synthetic-hash')
    ).rejects.toBeInstanceOf(ProviderResetWindowError)
    await vi.runAllTimersAsync()
    await refused
    expect(sends).toEqual(['2026-12-22T23:54:59.900Z'])
  })

  it('reports a key as not checked when the retry would come too late', async () => {
    // Its thirty-second limit covers the body, so it may start this late.
    vi.setSystemTime('2026-12-22T23:54:29Z')
    answer = () => new Response(null, { status: 503 })
    const pending = validateApiKeyWithTacticus('K'.repeat(36), true)
    await vi.runAllTimersAsync()
    const result = await pending
    expect(sends).toEqual(['2026-12-22T23:54:29.000Z'])
    expect(result.notChecked).toBeInstanceOf(ProviderResetWindowError)
    expect(result).toMatchObject({
      isValid: false,
      statusCode: 503,
      error:
        'We pause Tacticus requests around the daily server reset. Try again after 00:05 UTC.'
    })
  })

  it('raises no alert for a health check that was only deferred', async () => {
    vi.setSystemTime('2026-12-23T00:00:00Z')
    const { tacticus, loki } = await runExternalApiHealthChecks()
    expect(sends).toEqual([])
    for (const check of [tacticus, loki])
      expect(check).toMatchObject({
        reachable: null,
        deferred: {
          reason: 'daily_server_reset',
          until: '2026-12-23T00:05:00.000Z'
        }
      })
    const alerts = vi
      .mocked(addInfrastructureAlert)
      .mock.calls.map(([title]) => title)
    expect(alerts.filter((title) => /tacticus|loki/iu.test(title))).toEqual([])
  })
})

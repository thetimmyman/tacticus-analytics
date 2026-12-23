import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'
import { API_URLS } from '@tacticus/app-core/api-constants'

// Every check of our own systems passes, so only the outside services decide.
vi.mock('@/app/lib/health/infrastructure-health', () => {
  const passed = { checked: true, healthy: true }
  return {
    checkNginxRouting: vi.fn(),
    checkCloudflaredTunnel: vi.fn(),
    checkPostgrestSchemaHealth: vi.fn(),
    runInfrastructureHealthChecks: async () => ({
      memory: true,
      database: { connected: true, responseTimeMs: 1 },
      environment: true,
      dependencies: { nginx: passed, cloudflared: passed, postgrest: passed }
    })
  }
})
vi.mock('@/app/lib/health/data-integrity-health', () => ({
  runDataIntegrityHealthChecks: async () => ({
    seasonDataIntegrity: { healthy: true },
    syncGaps: { count: 0 },
    excludedGuilds: { count: 0 }
  })
}))
vi.mock('@/app/lib/health/system-health', () => ({
  runSystemHealthChecks: async () => ({
    diskSpace: { available: true },
    sslCertificate: { valid: true, daysUntilExpiry: 60 }
  })
}))
vi.mock('@/app/lib/health/sync-health', () => ({
  runSyncHealthChecks: async () => ({ totalActiveGuilds: 1, failingGuilds: 0 })
}))
vi.mock('@/app/lib/health/docker-health', () => ({
  runDockerHealthChecks: async () => ({ available: true, unhealthyCount: 0 })
}))
vi.mock('@/app/lib/health/realtime-health', () => ({
  runRealtimeHealthChecks: async () => ({ reachable: true })
}))
vi.mock('@/app/lib/health/backup-health', () => ({
  runBackupHealthChecks: async () => ({ backupHealthy: true, lastBackupAge: 1 })
}))
vi.mock('@/app/lib/health/admin-alerts', () => ({
  runAdminHealthChecks: async () => ({
    onboarding: { newGuildsToday: 0 },
    security: { suspiciousActivity: false }
  })
}))
vi.mock('@/app/lib/health/coverage-health', () => ({
  runCoverageHealthChecks: async () => ({ current: null })
}))
import { GET as detailed } from '@/app/api/health/detailed/route'
import { GET as externalApis } from '@/app/api/health/external-apis/route'

vi.unmock('@/supabase/functions/_shared/provider-reset-window')

const GAME_URLS: string[] = [API_URLS.TACTICUS.BASE, API_URLS.TACTICUS.LOKI]
const UNTIL = '2026-12-23T00:05:00.000Z'
const DEFERRED = [
  {
    api: 'tacticus',
    name: 'Tacticus API',
    reason: 'daily_server_reset',
    until: UNTIL
  },
  {
    api: 'loki',
    name: 'Loki API',
    reason: 'daily_server_reset',
    until: UNTIL
  }
]

/** Nothing here reaches a network: every request ends in this counting fake. */
let gameSends: string[]
let otherSends: string[]
let answerGame: () => Response
let otherStatus: Record<string, number>

beforeEach(() => {
  gameSends = []
  otherSends = []
  answerGame = () => new Response(null, { status: 200 })
  otherStatus = {}
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.stubEnv('PROVIDER_RESET_WINDOW_UTC', '')
  vi.stubEnv('HEALTH_CHECK_SECRET', 'synthetic-secret')
  vi.stubEnv('RESEND_API_KEY', 'synthetic-key')
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL) => {
      const url = input instanceof Request ? input.url : String(input)
      if (GAME_URLS.includes(url)) {
        gameSends.push(url)
        return answerGame()
      }
      const service = url.includes('discord') ? 'discord' : 'resend'
      otherSends.push(service)
      return new Response(null, { status: otherStatus[service] ?? 200 })
    })
  )
})

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
})

async function ask(route: (request: NextRequest) => Promise<Response>) {
  const response = await route(
    new NextRequest('http://localhost/api/health', {
      headers: { authorization: 'Bearer synthetic-secret' }
    })
  )
  const body = await response.json()
  // A 503 carries the same report inside the error.
  return { code: response.status, report: body.error?.metadata ?? body }
}

describe.each([
  // Each check has a ten-second limit, so this is the first one held back.
  ['ten seconds before the window', '2026-12-22T23:54:50Z'],
  ['the start of the window', '2026-12-22T23:55:00Z'],
  ['the reset', '2026-12-23T00:00:00Z'],
  ['the end of the window', '2026-12-23T00:04:59.999Z']
])('at %s', (_name, time) => {
  beforeEach(() => {
    vi.setSystemTime(time)
  })

  it('external-apis reports the game checks as unknown and sends none', async () => {
    const { code, report } = await ask(externalApis)
    expect(gameSends).toEqual([])
    expect(otherSends).toEqual(['discord', 'resend'])
    expect(code).toBe(200)
    expect(report).toMatchObject({
      status: 'unknown',
      summary: { allHealthy: null, unhealthyApis: [], deferredApis: DEFERRED },
      apis: {
        tacticus: { reachable: null, deferred: { until: UNTIL } },
        discord: { reachable: true },
        resend: { reachable: true },
        loki: { reachable: null, deferred: { until: UNTIL } }
      }
    })
  })

  it('detailed reports the game checks as unknown and sends none', async () => {
    const { code, report } = await ask(detailed)
    expect(gameSends).toEqual([])
    expect(code).toBe(200)
    expect(report).toMatchObject({
      status: 'unknown',
      summary: {
        externalApisHealthy: null,
        unhealthyExternalApis: [],
        deferredExternalApis: DEFERRED
      },
      details: {
        externalApis: {
          tacticus: { reachable: null, deferred: { until: UNTIL } },
          loki: { reachable: null, deferred: { until: UNTIL } }
        }
      }
    })
  })

  it.each(['discord', 'resend'])(
    'still reports a %s outage on both routes',
    async (service) => {
      otherStatus = { [service]: 500 }
      expect(await ask(externalApis)).toMatchObject({
        code: 200,
        report: {
          status: 'degraded',
          summary: {
            allHealthy: false,
            unhealthyApis: [service],
            deferredApis: DEFERRED
          }
        }
      })
      expect(await ask(detailed)).toMatchObject({
        code: 503,
        report: {
          status: 'unhealthy',
          summary: {
            externalApisHealthy: false,
            unhealthyExternalApis: [service],
            deferredExternalApis: DEFERRED
          }
        }
      })
      expect(gameSends).toEqual([])
    }
  )
})

describe.each([
  ['just before the last safe start', '2026-12-22T23:54:49.999Z'],
  ['when the window ends', '2026-12-23T00:05:00Z'],
  ['at noon', '2026-12-22T12:00:00Z']
])('%s', (_name, time) => {
  beforeEach(() => {
    vi.setSystemTime(time)
  })

  it('both routes check every service once and report it healthy', async () => {
    expect(await ask(externalApis)).toMatchObject({
      code: 200,
      report: {
        status: 'healthy',
        summary: { allHealthy: true, unhealthyApis: [], deferredApis: [] }
      }
    })
    expect(gameSends).toEqual(GAME_URLS)

    gameSends = []
    expect(await ask(detailed)).toMatchObject({
      code: 200,
      report: {
        status: 'healthy',
        summary: { externalApisHealthy: true, deferredExternalApis: [] }
      }
    })
    expect(gameSends).toEqual(GAME_URLS)
  })

  it('both routes report a real game outage as an outage', async () => {
    answerGame = () => {
      throw new TypeError('fetch failed')
    }
    expect(await ask(externalApis)).toMatchObject({
      code: 200,
      report: {
        status: 'degraded',
        summary: { unhealthyApis: ['tacticus', 'loki'], deferredApis: [] }
      }
    })
    expect(await ask(detailed)).toMatchObject({
      code: 503,
      report: {
        status: 'unhealthy',
        summary: { unhealthyExternalApis: ['tacticus', 'loki'] }
      }
    })
  })
})

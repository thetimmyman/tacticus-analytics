import { execFile, execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'
import { gzipSync } from 'node:zlib'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { distantResetWindow } from '@/supabase/functions/_shared/provider-reset-window-fixture'
import {
  CONFIG_REVIEW_LIMIT_SECONDS,
  describeConfigCopy,
  providerContractCoverage,
  readConfigProvenance,
  SNAPSHOT_REVIEW_LIMIT_SECONDS,
  snapshotRecency
} from '@/supabase/functions/_shared/version-freshness'

const now = Date.UTC(2030, 0, 1)
const ago = (seconds: number, from = now) =>
  new Date(from - seconds * 1000).toISOString()

const load = () => import('@/app/lib/metrics/version-freshness')
async function samples(name: string) {
  const { register } = await import('@/app/lib/metrics/registry')
  const { values } = await register.getSingleMetric(name)!.get()
  return values.map(({ labels, value }) => ({ ...labels, value }))
}

beforeEach(() => {
  vi.resetModules()
  Reflect.deleteProperty(globalThis, Symbol.for('tacticus.version-freshness'))
})

describe('contract coverage', () => {
  it.each(['/api/v1/player', '/api/v1/guild', '/api/v1/guildRaid'])(
    'needs no client metadata for the documented key-only path %s',
    (endpoint) => {
      expect(providerContractCoverage('official', endpoint)).toEqual({
        contract: 'documented',
        client_metadata: 'not-applicable'
      })
    }
  )

  it.each([
    ['official', '/api/v1/guildRaid/<id>'],
    ['official', 'unknown'],
    ['unregistered', '/api/v1/player']
  ])('leaves unreviewed coverage unknown for %s %s', (domain, endpoint) => {
    expect(providerContractCoverage(domain, endpoint)).toEqual({
      contract: 'unknown',
      client_metadata: 'unknown'
    })
  })

  it.each(['loki', 'cdn', 'websocket'])(
    'never reports the undocumented %s domain as verified',
    (domain) => {
      expect(providerContractCoverage(domain, '/api/v1/player')).toEqual({
        contract: 'undocumented',
        client_metadata: 'unverified'
      })
    }
  )
})

describe('config copy', () => {
  const config = (retrievedAt: string | null, configVersion = 'v1') => ({
    configVersion,
    retrievedAt
  })

  it.each([
    ['just retrieved', 0, 'recent'],
    ['at the review limit', CONFIG_REVIEW_LIMIT_SECONDS, 'recent'],
    ['past the review limit', CONFIG_REVIEW_LIMIT_SECONDS + 1, 'old']
  ])(
    'leaves the upstream version unknown when %s',
    (_label, ageSeconds, retrieval) => {
      expect(describeConfigCopy(config(ago(ageSeconds)), now)).toEqual({
        retrieval,
        upstreamVersion: 'unknown'
      })
    }
  )

  it('keeps the retrieval age visible when a version difference is observed', () => {
    expect(describeConfigCopy(config(ago(60)), now, true)).toEqual({
      retrieval: 'recent',
      upstreamVersion: 'difference-observed'
    })
  })

  it.each([
    ['no retrieval time', null],
    ['an unreadable retrieval time', 'recently'],
    ['a bare number', '5'],
    ['a retrieval time in the future', ago(-3600)]
  ])('reports an unknown retrieval with %s', (_label, retrievedAt) => {
    expect(describeConfigCopy(config(retrievedAt), now)).toEqual({
      retrieval: 'unknown',
      upstreamVersion: 'unknown'
    })
  })

  it('reads provenance without trusting its types', () => {
    expect(
      readConfigProvenance({ configVersion: 'v1', extractedAt: ago(60) })
    ).toEqual({ configVersion: 'v1', retrievedAt: ago(60) })
    for (const raw of [
      null,
      'text',
      { configVersion: 7, extractedAt: {} },
      { configVersion: '', extractedAt: ' ' }
    ])
      expect(readConfigProvenance(raw)).toEqual({
        configVersion: null,
        retrievedAt: null
      })
  })
})

describe('publisher snapshot age', () => {
  const seconds = now / 1000

  it.each([
    ['a new snapshot', seconds - 60, 'recent'],
    ['the limit', seconds - SNAPSHOT_REVIEW_LIMIT_SECONDS, 'recent'],
    ['past the limit', seconds - SNAPSHOT_REVIEW_LIMIT_SECONDS - 1, 'old'],
    ['small clock skew', seconds + 60, 'recent'],
    ['the future', seconds + 3600, 'unknown'],
    ['milliseconds instead of seconds', now, 'unknown'],
    ['zero', 0, 'unknown'],
    ['text', String(seconds), 'unknown'],
    ['not a number', Number.NaN, 'unknown'],
    ['nothing', undefined, 'unknown']
  ])('classifies %s', (_label, value, expected) => {
    expect(snapshotRecency(value, now)).toBe(expected)
  })
})

describe('what this process holds', () => {
  const directories: string[] = []
  const temporaryDirectory = () => {
    const directory = mkdtempSync(path.join(tmpdir(), 'version-freshness-'))
    directories.push(directory)
    return directory
  }

  beforeEach(() => {
    vi.spyOn(console, 'info').mockImplementation(() => undefined)
    vi.spyOn(console, 'warn').mockImplementation(() => undefined)
  })

  afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
    vi.unstubAllEnvs()
    for (const directory of directories.splice(0))
      rmSync(directory, { recursive: true, force: true })
  })

  const provenance = (configVersion: string, ageSeconds: number) => ({
    configVersion,
    retrievedAt: ago(ageSeconds, Date.now())
  })

  it('reports unknown, with no timestamps, before anything is loaded', async () => {
    await load()
    expect(await samples('tacticus_app_config_copy_info')).toEqual(
      ['season-configs', 'global-config'].map((consumer) => ({
        consumer,
        source: 'not-loaded',
        retrieval: 'unknown',
        upstream_version: 'unknown',
        value: 1
      }))
    )
    expect(
      await samples('tacticus_app_config_retrieved_timestamp_seconds')
    ).toEqual([])
    expect(
      await samples('tacticus_app_config_loaded_timestamp_seconds')
    ).toEqual([])
    expect(await samples('tacticus_app_client_metadata_status')).toEqual([
      { field: 'build-string', status: 'unknown', value: 1 }
    ])
  })

  it('never turns the newest possible copy into a claim to be current', async () => {
    const recorder = await load()
    // Retrieved just now, over the network, and matching the advertisement.
    recorder.recordConfigLoad('season-configs', {
      source: 'override',
      provenance: provenance('v1', 0)
    })
    recorder.recordConfigLoad('global-config', {
      source: 'network',
      provenance: provenance('v1', 0)
    })
    recorder.recordAdvertisedConfigVersion('v1')
    recorder.recordBuildStringSource('unverified')
    recorder.recordPlayerSnapshot({
      metaData: { lastUpdatedOn: Date.now() / 1000 }
    })
    for (const consumer of ['season-configs', 'global-config'] as const)
      expect(recorder.configCopy(consumer)).toMatchObject({
        retrieval: 'recent',
        upstreamVersion: 'unknown'
      })

    const { register } = await import('@/app/lib/metrics/registry')
    const exposed = (await register.metrics())
      .split('\n')
      .filter((line) => line && !line.startsWith('#'))
    expect(exposed.join('\n')).toContain('retrieval="recent"')
    for (const line of exposed)
      expect(line).not.toMatch(
        /(?<![a-z])(?:fresh|current|latest|verified|up.to.date)(?![a-z])/iu
      )
  })

  it('does not let a recent load make an old retrieval look recent', async () => {
    const { recordConfigLoad } = await load()
    const old = provenance('v1', CONFIG_REVIEW_LIMIT_SECONDS + 60)
    const before = Date.now() / 1000
    recordConfigLoad('season-configs', { source: 'baked', provenance: old })
    expect(await samples('tacticus_app_config_copy_info')).toContainEqual({
      consumer: 'season-configs',
      source: 'baked',
      retrieval: 'old',
      upstream_version: 'unknown',
      value: 1
    })
    const [loaded] = await samples(
      'tacticus_app_config_loaded_timestamp_seconds'
    )
    expect(loaded?.value).toBeGreaterThanOrEqual(before)
    expect(
      await samples('tacticus_app_config_retrieved_timestamp_seconds')
    ).toEqual([
      {
        consumer: 'season-configs',
        value: Date.parse(old.retrievedAt) / 1000
      }
    ])
  })

  it('follows an advertised change, and a rollback returns only to unknown', async () => {
    const recorder = await load()
    const upstream = () => recorder.configCopy('season-configs').upstreamVersion
    recorder.recordConfigLoad('season-configs', {
      source: 'baked',
      provenance: provenance('v1', 60)
    })
    expect(upstream()).toBe('unknown')
    recorder.recordAdvertisedConfigVersion('v2')
    expect(upstream()).toBe('difference-observed')
    recorder.recordAdvertisedConfigVersion('v1')
    expect(upstream()).toBe('unknown')
  })

  it('ignores an advertisement that predates the config', async () => {
    const recorder = await load()
    vi.useFakeTimers({ toFake: ['Date'] })
    try {
      vi.setSystemTime(now)
      recorder.recordAdvertisedConfigVersion('v1')
      vi.setSystemTime(now + 60_000)
      recorder.recordConfigLoad('season-configs', {
        source: 'override',
        provenance: provenance('v2', 1)
      })
      expect(recorder.configCopy('season-configs')).toMatchObject({
        upstreamVersion: 'unknown'
      })
    } finally {
      vi.useRealTimers()
    }
  })

  it('ignores an unusable advertised version', async () => {
    const recorder = await load()
    recorder.recordConfigLoad('season-configs', {
      source: 'baked',
      provenance: provenance('v1', 60)
    })
    for (const value of [undefined, null, '', 7])
      recorder.recordAdvertisedConfigVersion(value)
    expect(recorder.configCopy('season-configs')).toMatchObject({
      upstreamVersion: 'unknown'
    })
  })

  it('shares one record between bundled copies of the module', async () => {
    const first = await load()
    first.recordConfigLoad('season-configs', {
      source: 'baked',
      provenance: provenance('v1', 60)
    })
    vi.resetModules()
    const second = await load()
    expect(second.recordConfigLoad).not.toBe(first.recordConfigLoad)
    expect(second.configCopy('season-configs')).toMatchObject({
      source: 'baked',
      retrieval: 'recent'
    })
  })

  it('counts player responses by snapshot age and tolerates any body', async () => {
    const { recordPlayerSnapshot } = await load()
    const seconds = Date.now() / 1000
    recordPlayerSnapshot({ metaData: { lastUpdatedOn: seconds - 60 } })
    recordPlayerSnapshot({
      metaData: { lastUpdatedOn: seconds - 2 * SNAPSHOT_REVIEW_LIMIT_SECONDS }
    })
    for (const body of [null, undefined, 'text', {}, { metaData: null }])
      recordPlayerSnapshot(body)
    expect(await samples('tacticus_app_player_snapshots_total')).toEqual([
      { snapshot_age: 'recent', value: 1 },
      { snapshot_age: 'old', value: 1 },
      { snapshot_age: 'unknown', value: 5 }
    ])
  })

  const writeOverride = (
    directory: string,
    configVersion: string,
    ageSeconds: number
  ) =>
    writeFileSync(
      path.join(directory, 'GlobalConfig.json.gz'),
      gzipSync(
        JSON.stringify({
          configVersion,
          extractedAt: ago(ageSeconds, Date.now()),
          guildBoss: {
            misc: {},
            guildBossSeasonDataConfigsGDTO: {},
            guildBossSeasonConfigRotation: []
          }
        })
      )
    )

  it('shows a config held in memory falling behind the refreshed copy on disk', async () => {
    const directory = temporaryDirectory()
    vi.stubEnv('LOKI_CONFIG_OVERRIDE_DIR', directory)
    const wire = vi.fn(async () => new Response(null, { status: 404 }))
    vi.stubGlobal('fetch', wire)
    writeOverride(directory, 'synthetic-first', 120)
    await import('@/app/lib/loki/season-configs')
    const { configCopy } = await load()
    expect(configCopy('season-configs')).toEqual({
      source: 'override',
      retrieval: 'recent',
      upstreamVersion: 'unknown'
    })

    writeOverride(directory, 'synthetic-second', 60)
    const { getGlobalConfigSnapshot } =
      await import('@/app/lib/loki/global-config')
    await getGlobalConfigSnapshot()
    expect(configCopy('global-config')).toMatchObject({
      source: 'override',
      upstreamVersion: 'unknown'
    })
    expect(configCopy('season-configs')).toMatchObject({
      retrieval: 'recent',
      upstreamVersion: 'difference-observed'
    })

    // Rolling the override back leaves the older baked copy visibly behind.
    rmSync(path.join(directory, 'GlobalConfig.json.gz'))
    await getGlobalConfigSnapshot({ forceRefresh: true })
    expect(configCopy('global-config')).toMatchObject({
      source: 'baked',
      upstreamVersion: 'difference-observed'
    })
    expect(configCopy('season-configs')).toMatchObject({
      upstreamVersion: 'unknown'
    })
  })

  it('reports a config that cannot be found as missing', async () => {
    vi.stubEnv('LOKI_CONFIG_OVERRIDE_DIR', '')
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(null, { status: 404 }))
    )
    vi.spyOn(process, 'cwd').mockReturnValue(temporaryDirectory())
    await import('@/app/lib/loki/season-configs')
    const { getGlobalConfigSnapshot } =
      await import('@/app/lib/loki/global-config')
    await expect(getGlobalConfigSnapshot()).rejects.toThrow()
    const { configCopy } = await load()
    for (const consumer of ['season-configs', 'global-config'] as const)
      expect(configCopy(consumer)).toEqual({
        source: 'missing',
        retrieval: 'unknown',
        upstreamVersion: 'unknown'
      })
  })
})

describe('uncounted provider paths', () => {
  const PROVIDER_ADDRESS =
    /TACTICUS_API\.BASE_URL|API_URLS\.TACTICUS|CONFIG\.api\.(?:baseUrl|lokiUrl)|https:\/\/(?:api-live|cdn)\.loki\.snowprintstudios\.com|https:\/\/api\.tacticusgame\.com\/api\/v1/u
  const PLAIN_FETCH = /(?<![\w.])(?:globalThis\.)?fetch\(/u
  const COUNTED_SEND =
    /\b(?:providerFetch|edgeProviderFetch|fetchWithAbortTimeout|fetchWithCircuitBreaker|callTacticusApi)\b/u
  const bypassesCounters = (source: string) =>
    PROVIDER_ADDRESS.test(source) &&
    (PLAIN_FETCH.test(source) || !COUNTED_SEND.test(source))

  const ROOTS = ['app', 'packages/app-core', 'supabase/functions']
  // Address definitions and the counted boundary itself.
  const NOT_SENDERS = [
    'app/lib/network/provider-metrics.ts',
    'packages/app-core/src/api-constants.ts',
    'packages/app-core/src/app-config.ts',
    'supabase/functions/_shared/provider-admission.ts'
  ]
  const UNCOUNTED: Record<string, string[]> = {
    'app/api/guild/test-api-key/route.ts': ['guild-key-test'],
    'app/lib/health/external-api-health.ts': [
      'official-health-probe',
      'game-health-probe'
    ],
    'app/lib/jobs/reconcile-guild-ranks.ts': ['guild-rank-job'],
    'app/lib/loki/global-config-refresh.ts': ['config-version-discovery'],
    'packages/app-core/src/api-key-validation.ts': ['api-key-validation']
  }

  it('match every tracked backend file that sends outside the counters', () => {
    const listing = execFileSync('git', ['ls-files', '-z', '--', ...ROOTS], {
      encoding: 'utf8'
    })
    const tracked = listing
      .split('\0')
      .filter((file) => /(?<![._](?:test|spec))\.tsx?$/u.test(file))
    expect(tracked).toEqual(expect.arrayContaining(NOT_SENDERS))
    expect(
      tracked
        .filter((file) => !NOT_SENDERS.includes(file))
        .filter((file) => bypassesCounters(readFileSync(file, 'utf8')))
        .sort()
    ).toEqual(Object.keys(UNCOUNTED).sort())
  })

  it('all check the daily reset window themselves', () => {
    // The guild key test sends through this client.
    const senders: Record<string, string> = {
      'app/api/guild/test-api-key/route.ts': 'app/lib/api/guild-probe-client.ts'
    }
    for (const file of Object.keys(UNCOUNTED))
      expect(readFileSync(senders[file] ?? file, 'utf8'), file).toMatch(
        /\brefuseDuringReset(?:Window)?\(/u
      )
  })

  it('are all exposed by name with their contract', async () => {
    await load()
    const exposed = await samples('tacticus_app_provider_unobserved_path')
    expect(
      exposed.map((sample) => 'path' in sample && sample.path).sort()
    ).toEqual(Object.values(UNCOUNTED).flat().sort())
    // The rank job reads a documented endpoint; only its send count is unknown.
    expect(exposed).toContainEqual({
      path: 'guild-rank-job',
      domain: 'official',
      contract: 'documented',
      value: 1
    })
  })

  it('are recognised by how they send', () => {
    const address = 'const url = API_URLS.TACTICUS.BASE\n'
    expect(bypassesCounters(`${address}await fetch(url)`)).toBe(true)
    expect(bypassesCounters(`${address}await otherHelper(url)`)).toBe(true)
    // Text search tools skip a file that contains a null byte.
    expect(bypassesCounters(`\0${address}await fetch(url)`)).toBe(true)
    expect(
      bypassesCounters(`${address}await providerFetch(url); await fetch(other)`)
    ).toBe(true)
    expect(bypassesCounters(`${address}await providerFetch(url)`)).toBe(false)
    expect(bypassesCounters("await fetch('/api/season/latest')")).toBe(false)
  })
})

describe('synthetic loopback cases', () => {
  const run = promisify(execFile)
  type Sample = Record<string, string | number>
  interface Report {
    result: Record<string, unknown> | null
    metrics: Record<string, number>
    wire: Array<{ method: string; path: string; headerNames: string[] }>
    suppliedHeaderNames: string[][]
    calls: Sample[]
    retries: Sample[]
    snapshots: Sample[]
    configs: Sample[]
    retrieved: Sample[]
    loaded: Sample[]
    clientMetadata: Sample[]
    unobserved: Sample[]
  }

  async function observe(scenario: string) {
    const { stdout } = await run(
      process.execPath,
      [
        '--import',
        'tsx',
        fileURLToPath(
          new URL(
            '../../fixtures/network/version-freshness.mts',
            import.meta.url
          )
        ),
        scenario
      ],
      {
        cwd: process.cwd(),
        timeout: 9000,
        env: {
          PATH: process.env.PATH,
          NODE_ENV: 'production',
          LOG_LEVEL: 'info',
          NEXT_PUBLIC_RUNTIME_PROFILE: 'hosted',
          PROVIDER_ADMISSION_MODE: 'off',
          PROVIDER_RESET_WINDOW_UTC: distantResetWindow()
        }
      }
    )
    expect(stdout).not.toContain('synthetic-player-key')
    const records = stdout
      .trim()
      .split('\n')
      .map((line) => JSON.parse(line) as Record<string, unknown>)
    const report = records.find((record) => record.event === 'fixture_result')
    expect(report).toBeDefined()
    return {
      report: report as unknown as Report,
      dispatches: records.filter(
        (record) => record.event === 'provider_dispatch'
      )
    }
  }
  const total = (samples: Sample[]) =>
    samples.reduce((sum, sample) => sum + Number(sample.value), 0)
  const count = (samples: Sample[], age: string) =>
    samples.find((sample) => sample.snapshot_age === age)?.value

  it('sends a documented request with only a key and reads a recent snapshot', async () => {
    const { report, dispatches } = await observe('documented-key-only')
    expect(report.result).toMatchObject({ status: 200 })
    expect(report.wire).toHaveLength(1)
    expect(report.wire[0]).toMatchObject({
      method: 'GET',
      path: '/api/v1/player'
    })
    // Exactly what the application supplies: no client version or device field.
    expect(report.suppliedHeaderNames).toEqual([['accept', 'x-api-key']])
    expect(
      report.wire[0]?.headerNames.filter((name) =>
        /version|build|device|unity|config/i.test(name)
      )
    ).toEqual([])
    expect(dispatches).toHaveLength(1)
    expect(dispatches[0]).toMatchObject({
      endpoint: '/api/v1/player',
      contract: 'documented',
      client_metadata: 'not-applicable'
    })
    expect(total(report.calls)).toBe(1)
    expect(count(report.snapshots, 'recent')).toBe(1)
    expect(count(report.snapshots, 'old')).toBe(0)
  })

  it('counts both sends of a retry and does not call its old snapshot recent', async () => {
    const { report, dispatches } = await observe('retry-old-snapshot')
    expect(report.wire).toHaveLength(2)
    expect(dispatches.map((record) => record.retry)).toEqual([false, true])
    expect(report.metrics).toMatchObject({
      api_calls: 2,
      api_errors: 1,
      api_retry_count: 1
    })
    expect(total(report.calls)).toBe(2)
    expect(total(report.retries)).toBe(1)
    // One decoded player response, received just now, two days old.
    expect(count(report.snapshots, 'recent')).toBe(0)
    expect(count(report.snapshots, 'old')).toBe(1)
  })

  it('shows an old config and a pinned build behind an undocumented path, and no send from cache', async () => {
    const { report, dispatches } = await observe('undocumented-config')
    expect(report.result).toEqual({ source: 'disk', cachedSends: 0 })
    expect(report.wire).toHaveLength(2)
    expect(total(report.calls)).toBe(2)
    expect(dispatches).toHaveLength(2)
    for (const dispatch of dispatches)
      expect(dispatch).toMatchObject({
        domain: 'loki',
        contract: 'undocumented',
        client_metadata: 'unverified'
      })
    expect(report.configs).toContainEqual({
      consumer: 'global-config',
      source: 'baked',
      retrieval: 'old',
      upstream_version: 'unknown',
      value: 1
    })
    expect(Number(report.loaded[0]?.value)).toBeGreaterThan(
      Number(report.retrieved[0]?.value) + CONFIG_REVIEW_LIMIT_SECONDS
    )
    expect(report.clientMetadata).toEqual([
      { field: 'build-string', status: 'pinned-fallback', value: 1 }
    ])
  })

  it('names the probes that bypass the counters instead of counting them as zero', async () => {
    const { report, dispatches } = await observe('health-probes')
    expect(report.wire.map(({ method }) => method)).toEqual(['HEAD', 'HEAD'])
    expect(dispatches).toHaveLength(0)
    expect(total(report.calls)).toBe(0)
    expect(report.unobserved.map((sample) => sample.path)).toEqual(
      expect.arrayContaining(['official-health-probe', 'game-health-probe'])
    )
  })
})

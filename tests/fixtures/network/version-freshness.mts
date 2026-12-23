import assert from 'node:assert/strict'
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import { registerHooks } from 'node:module'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { startClockAt } from '../../../supabase/functions/_shared/provider-reset-window-fixture.ts'

startClockAt('12:00')

// Real application modules against a loopback server. Every address is
// synthetic, and a request to any unlisted host fails the run.
registerHooks({
  resolve(specifier, context, nextResolve) {
    return specifier === 'server-only'
      ? {
          url: new URL('../../mocks/server-only.ts', import.meta.url).href,
          shortCircuit: true
        }
      : nextResolve(specifier, context)
  }
})
const { captureProviderMetrics } =
  await import('../../../app/lib/network/provider-metrics.ts')
const { useOutboundKillSwitchReader } =
  await import('../../../app/lib/network/outbound-kill-switch.ts')
const { getSharedFetch } =
  await import('../../../app/lib/network/undici-agent.ts')
const { register } = await import('../../../app/lib/metrics/registry.ts')
const { TacticusAPIClient } =
  await import('../../../app/lib/api/tacticus-client.ts')
const { runExternalApiHealthChecks } =
  await import('../../../app/lib/health/external-api-health.ts')

const scenario = process.argv[2]
const DAY_SECONDS = 24 * 60 * 60
const snapshotAgeSeconds =
  scenario === 'retry-old-snapshot' ? 2 * DAY_SECONDS : 60

const wire: Array<{
  method: string | undefined
  path: string | undefined
  headerNames: string[]
}> = []
const suppliedHeaderNames: string[][] = []
const server = createServer((request, response) => {
  wire.push({
    method: request.method,
    path: request.url,
    headerNames: Object.keys(request.headers).sort()
  })
  const attempt = wire.length
  request.resume()
  request.on('end', () => {
    response.setHeader('content-type', 'application/json')
    if (scenario === 'undocumented-config') response.statusCode = 404
    if (scenario === 'retry-old-snapshot' && attempt === 1)
      response.statusCode = 503
    if (request.method === 'HEAD' || response.statusCode !== 200) {
      response.end()
      return
    }
    response.end(
      JSON.stringify({
        player: { details: { name: 'Synthetic', powerLevel: 1 } },
        metaData: {
          lastUpdatedOn: Math.floor(Date.now() / 1000) - snapshotAgeSeconds
        }
      })
    )
  })
})
await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
const address = server.address()
assert(address && typeof address !== 'string')
const endpoint = `http://127.0.0.1:${address.port}`
const nativeFetch = getSharedFetch()

globalThis.fetch = (input, init) => {
  const url = new URL(input instanceof Request ? input.url : String(input))
  if (url.hostname === 'discord.com')
    return Promise.resolve(new Response(null, { status: 204 }))
  assert(
    ['api.tacticusgame.com', 'api-live.loki.snowprintstudios.com'].includes(
      url.hostname
    ),
    'request to an unlisted host'
  )
  assert(!(input instanceof Request))
  suppliedHeaderNames.push([...new Headers(init?.headers).keys()].sort())
  return nativeFetch(endpoint + url.pathname, init)
}
useOutboundKillSwitchReader(async () => 'public')

async function samples(name: string) {
  const metric = register.getSingleMetric(name)
  assert(metric, `${name} is not registered`)
  const { values } = await metric.get()
  return values.map(({ labels, value }) => ({ ...labels, value }))
}

const workdir = await mkdtemp(path.join(tmpdir(), 'version-freshness-'))
try {
  const { result, metrics } = await captureProviderMetrics(async () => {
    const client = new TacticusAPIClient()
    if (scenario === 'documented-key-only')
      return client.getPlayerResult('synthetic-player-key')
    if (scenario === 'retry-old-snapshot')
      return client.getPlayerWithRetry('synthetic-player-key', {
        maxRetries: 1
      })
    if (scenario === 'health-probes')
      return runExternalApiHealthChecks({ emitAlerts: false })

    assert.equal(scenario, 'undocumented-config')
    // The config modules resolve their data directory from the working directory.
    const dataDir = path.join(workdir, 'data', 'loki-api')
    await mkdir(dataDir, { recursive: true })
    await writeFile(
      path.join(dataDir, 'GlobalConfig.json'),
      JSON.stringify({
        configVersion: 'synthetic-old',
        extractedAt: new Date(
          Date.now() - 40 * DAY_SECONDS * 1000
        ).toISOString()
      })
    )
    process.chdir(workdir)
    const { getGlobalConfigSnapshot } =
      await import('../../../app/lib/loki/global-config.ts')
    const { resolveLokiBuildString } =
      await import('../../../app/lib/loki/build-string.ts')
    const first = await getGlobalConfigSnapshot()
    const build = await resolveLokiBuildString()
    const afterFirst = wire.length
    assert.equal(await getGlobalConfigSnapshot(), first)
    assert.equal(await resolveLokiBuildString(), build)
    return { source: first.source, cachedSends: wire.length - afterFirst }
  })
  const report = {
    event: 'fixture_result',
    result,
    metrics,
    wire,
    suppliedHeaderNames,
    calls: await samples('tacticus_app_provider_calls_total'),
    retries: await samples('tacticus_app_provider_retries_total'),
    snapshots: await samples('tacticus_app_player_snapshots_total'),
    configs: await samples('tacticus_app_config_copy_info'),
    retrieved: await samples('tacticus_app_config_retrieved_timestamp_seconds'),
    loaded: await samples('tacticus_app_config_loaded_timestamp_seconds'),
    clientMetadata: await samples('tacticus_app_client_metadata_status'),
    unobserved: await samples('tacticus_app_provider_unobserved_path')
  }
  await new Promise<void>((resolve, reject) =>
    process.stdout.write(`${JSON.stringify(report)}\n`, (error) =>
      error ? reject(error) : resolve()
    )
  )
} finally {
  server.closeAllConnections()
  await new Promise<void>((resolve) => server.close(() => resolve()))
  await rm(workdir, { recursive: true, force: true })
}

import { Counter, Gauge } from 'prom-client'
import { register } from '@/app/lib/metrics/registry'
import {
  describeConfigCopy,
  isoTimestampMs,
  snapshotRecency,
  type ConfigCopyState,
  type ConfigProvenance
} from '@/supabase/functions/_shared/version-freshness'

/**
 * What this process holds, computed at scrape time from recorded provenance.
 * Recording never reads a file, sends a request or throws.
 */
const CONSUMERS = ['season-configs', 'global-config'] as const
type ConfigConsumer = (typeof CONSUMERS)[number]
type BuildStringSource = 'unverified' | 'pinned-fallback'

interface ConfigLoad {
  source: 'baked' | 'override' | 'network'
  provenance: ConfigProvenance
  loadedAtMs: number
}

interface FreshnessState {
  /** Null records a load that found no usable config. */
  configs: Map<ConfigConsumer, ConfigLoad | null>
  advertised: { version: string; atMs: number } | null
  buildString: BuildStringSource | null
}

// Bundled entry points can hold separate copies of this module in one process.
const STATE_KEY = Symbol.for('tacticus.version-freshness')
const shared = globalThis as typeof globalThis & {
  [STATE_KEY]?: FreshnessState
}
const state = (shared[STATE_KEY] ??= {
  configs: new Map(),
  advertised: null,
  buildString: null
})

export function recordConfigLoad(
  consumer: ConfigConsumer,
  load: Omit<ConfigLoad, 'loadedAtMs'> | null
): void {
  state.configs.set(consumer, load && { ...load, loadedAtMs: Date.now() })
}

/** The version the drift check last saw. Its source is undocumented. */
export function recordAdvertisedConfigVersion(version: unknown): void {
  if (typeof version !== 'string' || !version) return
  state.advertised = { version, atMs: Date.now() }
}

export function recordBuildStringSource(source: BuildStringSource): void {
  state.buildString = source
}

function hasVersionDifference({ provenance }: ConfigLoad): boolean {
  const { configVersion } = provenance
  if (!configVersion) return false
  const retrieved = isoTimestampMs(provenance.retrievedAt)
  const { advertised } = state
  // An advertisement older than the config itself says nothing about it.
  if (
    advertised &&
    advertised.version !== configVersion &&
    !(retrieved > advertised.atMs)
  )
    return true
  return [...state.configs.values()].some(
    (other) =>
      other?.provenance.configVersion &&
      other.provenance.configVersion !== configVersion &&
      isoTimestampMs(other.provenance.retrievedAt) > retrieved
  )
}

interface HeldConfig extends ConfigCopyState {
  source: ConfigLoad['source'] | 'missing' | 'not-loaded'
}

export function configCopy(consumer: ConfigConsumer): HeldConfig {
  const load = state.configs.get(consumer)
  if (!load)
    return {
      source: load === null ? 'missing' : 'not-loaded',
      retrieval: 'unknown',
      upstreamVersion: 'unknown'
    }
  return {
    source: load.source,
    ...describeConfigCopy(
      load.provenance,
      Date.now(),
      hasVersionDifference(load)
    )
  }
}

new Gauge({
  name: 'tacticus_app_config_copy_info',
  help: 'The game config copy each consumer in this process holds, always 1. A recent retrieval does not mean the version is current',
  labelNames: ['consumer', 'source', 'retrieval', 'upstream_version'],
  registers: [register],
  collect() {
    this.reset()
    for (const consumer of CONSUMERS) {
      const { source, retrieval, upstreamVersion } = configCopy(consumer)
      this.set(
        { consumer, source, retrieval, upstream_version: upstreamVersion },
        1
      )
    }
  }
})

function configTimestamp(
  name: string,
  help: string,
  instantMs: (load: ConfigLoad) => number
): void {
  new Gauge({
    name,
    help,
    labelNames: ['consumer'],
    registers: [register],
    collect() {
      this.reset()
      for (const [consumer, load] of state.configs) {
        const instant = load ? instantMs(load) : Number.NaN
        if (Number.isFinite(instant)) this.set({ consumer }, instant / 1000)
      }
    }
  })
}
configTimestamp(
  'tacticus_app_config_retrieved_timestamp_seconds',
  'When the held game config was obtained from its source; absent when unknown',
  ({ provenance }) => isoTimestampMs(provenance.retrievedAt)
)
configTimestamp(
  'tacticus_app_config_loaded_timestamp_seconds',
  'When this process loaded the held game config; a restart resets it',
  ({ loadedAtMs }) => loadedAtMs
)

new Gauge({
  name: 'tacticus_app_client_metadata_status',
  help: 'Provenance of the client build string used on undocumented paths; a missing series gives no evidence',
  labelNames: ['field', 'status'],
  registers: [register],
  collect() {
    this.reset()
    this.set(
      { field: 'build-string', status: state.buildString ?? 'unknown' },
      1
    )
  }
})

// These send through a plain fetch, outside the counted dispatch boundary. The
// guild key test also reads a member path with no reviewed published entry.
const UNOBSERVED_PATHS = [
  { path: 'api-key-validation', domain: 'official', contract: 'documented' },
  { path: 'guild-rank-job', domain: 'official', contract: 'documented' },
  { path: 'guild-key-test', domain: 'official', contract: 'unknown' },
  { path: 'official-health-probe', domain: 'official', contract: 'unknown' },
  { path: 'game-health-probe', domain: 'loki', contract: 'undocumented' },
  { path: 'config-version-discovery', domain: 'loki', contract: 'undocumented' }
]

const unobservedPaths = new Gauge({
  name: 'tacticus_app_provider_unobserved_path',
  help: 'Known provider paths that bypass the dispatch counters; their send count is unknown, not zero',
  labelNames: ['path', 'domain', 'contract'],
  registers: [register]
})
for (const labels of UNOBSERVED_PATHS) unobservedPaths.set(labels, 1)

const playerSnapshots = new Counter({
  name: 'tacticus_app_player_snapshots_total',
  help: 'Official player responses by age of the publisher snapshot they carried, not by response time',
  labelNames: ['snapshot_age'],
  registers: [register]
})
for (const age of ['recent', 'old', 'unknown'])
  playerSnapshots.inc({ snapshot_age: age }, 0)

/** Takes the decoded player response and keeps nothing from it. */
export function recordPlayerSnapshot(response: unknown): void {
  const metaData = (response as { metaData?: unknown } | null)?.metaData
  const lastUpdatedOn = (metaData as { lastUpdatedOn?: unknown } | null)
    ?.lastUpdatedOn
  playerSnapshots.inc({
    snapshot_age: snapshotRecency(lastUpdatedOn, Date.now())
  })
}

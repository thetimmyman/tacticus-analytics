// Version and age reporting shared by the Node and edge runtimes.
// Nothing here selects, changes, delays or refuses a request.

interface ProviderContractCoverage {
  contract: 'documented' | 'undocumented' | 'unknown'
  client_metadata: 'not-applicable' | 'unverified' | 'unknown'
}

// The publisher's public developer API takes a key and no client metadata.
// The by-season raid path stays unknown until its published entry is reviewed.
const DOCUMENTED_KEY_ONLY = new Set([
  '/api/v1/player',
  '/api/v1/guild',
  '/api/v1/guildRaid'
])
const UNDOCUMENTED_DOMAINS = new Set(['loki', 'cdn', 'websocket'])

export function providerContractCoverage(
  domain: string,
  endpoint: string
): ProviderContractCoverage {
  if (domain === 'official' && DOCUMENTED_KEY_ONLY.has(endpoint))
    return { contract: 'documented', client_metadata: 'not-applicable' }
  if (UNDOCUMENTED_DOMAINS.has(domain))
    return { contract: 'undocumented', client_metadata: 'unverified' }
  return { contract: 'unknown', client_metadata: 'unknown' }
}

export interface ConfigProvenance {
  configVersion: string | null
  /** When the config was obtained from its source, never when it was loaded. */
  retrievedAt: string | null
}

type Recency = 'recent' | 'old' | 'unknown'

export interface ConfigCopyState {
  /** How long ago this copy was obtained. A recent copy can be outdated. */
  retrieval: Recency
  /**
   * There is deliberately no value for "current": no published source states
   * the latest version, so differences are observations, not proof of release ordering.
   */
  upstreamVersion: 'unknown' | 'difference-observed'
}

const DAY_SECONDS = 24 * 60 * 60
// The longest gap between reviewed config captures so far.
export const CONFIG_REVIEW_LIMIT_SECONDS = 35 * DAY_SECONDS
// This application's own limit; the publisher states no maximum snapshot age.
export const SNAPSHOT_REVIEW_LIMIT_SECONDS = DAY_SECONDS
const CLOCK_SKEW_SECONDS = 5 * 60

const nonEmpty = (value: unknown): string | null =>
  typeof value === 'string' && value.trim() ? value : null

export function readConfigProvenance(raw: unknown): ConfigProvenance {
  const config =
    raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {}
  return {
    configVersion: nonEmpty(config.configVersion),
    retrievedAt: nonEmpty(config.extractedAt)
  }
}

/** NaN unless the value is a full ISO timestamp. */
export function isoTimestampMs(value: string | null): number {
  return value && /^\d{4}-\d{2}-\d{2}T/.test(value)
    ? Date.parse(value)
    : Number.NaN
}

/** Unknown for anything that cannot be a past instant, including clock errors. */
function recency(
  instantMs: number,
  nowMs: number,
  limitSeconds: number
): Recency {
  const ageSeconds = (nowMs - instantMs) / 1000
  if (!(instantMs > 0) || ageSeconds < -CLOCK_SKEW_SECONDS) return 'unknown'
  return ageSeconds > limitSeconds ? 'old' : 'recent'
}

export function describeConfigCopy(
  { retrievedAt }: ConfigProvenance,
  nowMs: number,
  differenceObserved = false
): ConfigCopyState {
  return {
    retrieval: recency(
      isoTimestampMs(retrievedAt),
      nowMs,
      CONFIG_REVIEW_LIMIT_SECONDS
    ),
    upstreamVersion: differenceObserved ? 'difference-observed' : 'unknown'
  }
}

/**
 * Age of the publisher's player snapshot from the documented
 * `metaData.lastUpdatedOn`, in Unix seconds. A new response can carry an old
 * snapshot, so the receipt time is never used in its place.
 */
export function snapshotRecency(
  lastUpdatedOn: unknown,
  nowMs: number
): Recency {
  return typeof lastUpdatedOn === 'number'
    ? recency(lastUpdatedOn * 1000, nowMs, SNAPSHOT_REVIEW_LIMIT_SECONDS)
    : 'unknown'
}

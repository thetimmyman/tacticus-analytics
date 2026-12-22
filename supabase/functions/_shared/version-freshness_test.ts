import { deepStrictEqual as assertEquals } from 'node:assert'
import {
  CONFIG_REVIEW_LIMIT_SECONDS,
  describeConfigCopy,
  providerContractCoverage,
  readConfigProvenance,
  snapshotRecency
} from './version-freshness.ts'

const now = Date.UTC(2030, 0, 1)
const config = (ageSeconds: number) =>
  readConfigProvenance({
    configVersion: 'synthetic-v1',
    extractedAt: new Date(now - ageSeconds * 1000).toISOString()
  })

Deno.test('the edge runtime classifies contracts like the app tier', () => {
  assertEquals(providerContractCoverage('official', '/api/v1/guildRaid'), {
    contract: 'documented',
    client_metadata: 'not-applicable'
  })
  assertEquals(providerContractCoverage('loki', 'unknown'), {
    contract: 'undocumented',
    client_metadata: 'unverified'
  })
  assertEquals(providerContractCoverage('official', 'unknown'), {
    contract: 'unknown',
    client_metadata: 'unknown'
  })
})

Deno.test('a recent override still has an unknown upstream version', () => {
  assertEquals(describeConfigCopy(config(0), now), {
    retrieval: 'recent',
    upstreamVersion: 'unknown'
  })
  assertEquals(
    describeConfigCopy(config(CONFIG_REVIEW_LIMIT_SECONDS + 1), now),
    { retrieval: 'old', upstreamVersion: 'unknown' }
  )
  assertEquals(describeConfigCopy(readConfigProvenance({}), now), {
    retrieval: 'unknown',
    upstreamVersion: 'unknown'
  })
})

Deno.test('a millisecond snapshot time is not read as seconds', () => {
  assertEquals(snapshotRecency(now / 1000 - 60, now), 'recent')
  assertEquals(snapshotRecency(now, now), 'unknown')
})

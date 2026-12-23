import { deepStrictEqual, rejects, strictEqual } from 'node:assert'
import { useOutboundKillSwitchReader } from './outbound-kill-switch.ts'
import {
  ProviderAdmissionError,
  ProviderResetWindowError
} from './provider-admission.ts'
import { edgeProviderFetch } from './provider-fetch.ts'
import { providerResetPause } from './provider-reset-window.ts'
import { RESET_WINDOW_CASES } from './provider-reset-window-fixture.ts'
import {
  type EdgeFunctionTimeouts,
  retryWithTimeout,
  timeoutFetch
} from './timeout-utils.ts'

const MINUTE = 60_000
const OPENS = Date.parse('2026-12-22T23:55:00Z')
const MIDNIGHT = Date.parse('2026-12-23T00:00:00Z')
const ENDS = Date.parse('2026-12-23T00:05:00Z')
const GUILD_URL = 'https://api.tacticusgame.com/api/v1/guild'
const URLS = [
  GUILD_URL,
  'https://api-live.loki.snowprintstudios.com/synthetic',
  'https://cdn.loki.snowprintstudios.com/synthetic'
]
const envNames = ['PROVIDER_ADMISSION_MODE', 'PROVIDER_RESET_WINDOW_UTC']

interface Fakes {
  setTime(now: number): void
  sends(): number
}

/** Runs with a fake clock and a counting fetch, so nothing reaches a network. */
async function withFakes(run: (fakes: Fakes) => Promise<void>): Promise<void> {
  const previous = envNames.map((name) => Deno.env.get(name))
  const originalFetch = globalThis.fetch
  const originalNow = Date.now
  let now = 0
  let sends = 0
  try {
    envNames.forEach((name) => Deno.env.delete(name))
    useOutboundKillSwitchReader(() => Promise.resolve('public'))
    Date.now = () => now
    globalThis.fetch = () => {
      sends++
      return Promise.resolve(new Response(null, { status: 204 }))
    }
    await run({
      setTime: (time) => {
        now = time
      },
      sends: () => sends
    })
  } finally {
    globalThis.fetch = originalFetch
    Date.now = originalNow
    useOutboundKillSwitchReader(null)
    envNames.forEach((name, i) => {
      const before = previous[i]
      if (before === undefined) Deno.env.delete(name)
      else Deno.env.set(name, before)
    })
  }
}

Deno.test('the window includes its start and excludes its end', () => {
  const pause = (now: number) => providerResetPause({ now, endsWithinMs: 999 })
  const windowMs = 10 * MINUTE
  strictEqual(pause(OPENS - 1000), null)
  deepStrictEqual(pause(OPENS), { waitMs: windowMs, windowMs })
  deepStrictEqual(pause(ENDS - 1000), { waitMs: 1000, windowMs })
  strictEqual(pause(ENDS), null)
})

Deno.test('edge functions send nothing during the window', async () => {
  await withFakes(async ({ setTime, sends }) => {
    setTime(OPENS - 1)
    for (const url of URLS) await edgeProviderFetch(url)
    strictEqual(sends(), URLS.length)

    for (let now = OPENS; now < ENDS; now += 1000) {
      setTime(now)
      for (const url of URLS)
        await rejects(() => edgeProviderFetch(url), ProviderResetWindowError)
    }
    strictEqual(sends(), URLS.length)

    setTime(ENDS)
    for (const url of URLS) await edgeProviderFetch(url)
    strictEqual(sends(), URLS.length * 2)
  })
})

for (const [name, setting, before, after] of RESET_WINDOW_CASES)
  Deno.test(`edge functions send nothing at midnight, set to ${name}`, () =>
    withFakes(async ({ setTime, sends }) => {
      Deno.env.set('PROVIDER_RESET_WINDOW_UTC', setting)
      const opens = MIDNIGHT - before * MINUTE
      const ends = MIDNIGHT + after * MINUTE
      for (const now of [opens, OPENS, MIDNIGHT, ENDS - 1, ends - 1]) {
        setTime(now)
        await rejects(
          () => edgeProviderFetch(GUILD_URL),
          ProviderResetWindowError
        )
      }
      strictEqual(sends(), 0)

      for (const now of [opens - 1, ends, MIDNIGHT + 720 * MINUTE]) {
        setTime(now)
        await edgeProviderFetch(GUILD_URL)
      }
      strictEqual(sends(), 3)
    })
  )

Deno.test('edge functions send nothing while the clock gives no time', () =>
  withFakes(async ({ setTime, sends }) => {
    setTime(Number.NaN)
    await rejects(
      () => edgeProviderFetch(GUILD_URL),
      (error) =>
        error instanceof ProviderAdmissionError &&
        !(error instanceof ProviderResetWindowError)
    )
    strictEqual(sends(), 0)
  })
)

Deno.test(
  'a timed request starts only if its limit ends before the window',
  async () => {
    await withFakes(async ({ setTime, sends }) => {
      const timeouts = {
        getTimeout: () => 5000,
        createSignal: () => new AbortController().signal
      } as unknown as EdgeFunctionTimeouts
      const read = () => timeoutFetch(GUILD_URL, {}, 'api_request', timeouts)

      setTime(OPENS - 5000)
      await rejects(read, ProviderResetWindowError)
      strictEqual(sends(), 0)

      setTime(OPENS - 5001)
      await read()
      strictEqual(sends(), 1)
    })
  }
)

Deno.test('the edge retry helper does not repeat a refusal', async () => {
  await withFakes(async ({ setTime, sends }) => {
    setTime(Date.parse('2026-12-23T00:00:00Z'))
    const timeouts = {
      canStartOperation: () => true,
      getTimeout: () => 5000,
      getMetrics: () => ({ remaining: 60_000 })
    } as unknown as EdgeFunctionTimeouts
    let attempts = 0
    const read = () => {
      attempts++
      return edgeProviderFetch(GUILD_URL)
    }
    await rejects(
      () => retryWithTimeout(read, 'api_request', timeouts, 3),
      ProviderResetWindowError
    )
    strictEqual(attempts, 1)
    strictEqual(sends(), 0)
  })
})

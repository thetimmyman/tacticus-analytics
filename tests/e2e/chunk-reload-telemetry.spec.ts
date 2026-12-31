import { createServer, type IncomingMessage, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import path from 'node:path'
import { build } from 'esbuild'
import { expect, test, type Page } from '@playwright/test'

// Native-browser proof for the client chunk-reload telemetry: the real
// instrumentation-client bundle and the locked Sentry browser SDK run in
// Chromium against a local server. A stale lazy chunk 404s, the page reloads,
// and every event the SDK sends through the /monitoring tunnel is counted.
//
// Run: npx playwright test tests/e2e/chunk-reload-telemetry.spec.ts

const REPO_ROOT = path.resolve(__dirname, '..', '..')
const BUILD_ID = 'native-chunk-reload-build'
const GUARD_KEY = `tacticus_chunk_reload_${BUILD_ID}`
const SLOW_RELOAD_MS = 2600
const SETTLE_MS = 5000

type ListenerOrder = 'chunk-first' | 'global-first'
type Failure =
  'direct' | 'wrapped' | 'nested' | 'siblings' | 'independent-nested'

interface Scenario {
  order: ListenerOrder
  failure: Failure
  /** Delay before the server answers the reload request. */
  reloadDelayMs?: number
  /** Register a beforeunload handler that the test dismisses. */
  beforeUnloadPrompt?: boolean
  /** Call window.stop() this long after the failure, while the reload is in flight. */
  stopAfterMs?: number
  /** Fail again in the reloaded document. */
  failAgainAfterReload?: boolean
}

interface ServerState {
  scenario: Scenario
  pageHits: number
  events: Array<Record<string, unknown>>
}

let bundle = ''
let server: Server
let origin = ''
const state: ServerState = {
  scenario: { order: 'chunk-first', failure: 'direct' },
  pageHits: 0,
  events: []
}

function failureScript(failure: Failure): string {
  const load = `import('/_next/static/chunks/stale-' + Date.now() + '.js')`
  const sibling = (name: string) =>
    `import('/_next/static/chunks/sibling-${name}-' + Date.now() + '.js')`
  switch (failure) {
    case 'direct':
      return `${load}`
    case 'wrapped':
      return `${load}.catch((cause) => { throw new Error('Lazy route failed to load', { cause }) })`
    case 'nested':
      return `${load}.catch((inner) => {
        inner.name = 'ChunkLoadError'
        throw new Error('Outer failure', { cause: new Error('Middle wrapper', { cause: inner }) })
      })`
    case 'siblings':
      // One route needs several chunks of the same stale build.
      return `${load}; ${sibling('a')}; ${sibling('b')}.catch((cause) => { throw new Error('Lazy route failed to load', { cause }) })`
    case 'independent-nested':
      // A stale chunk starts the reload and a recognized sibling follows; while
      // the reload is pending, a separate lazy import fails behind two wrappers.
      return `${load}; ${sibling('a')}; setTimeout(() => {
        import('/_next/static/chunks/independent-' + Date.now() + '.js').catch((inner) => {
          inner.name = 'ChunkLoadError'
          throw new Error('Independent outer failure', { cause: new Error('Independent middle wrapper', { cause: inner }) })
        })
      }, 100)`
  }
}

const GLOBAL_FIRST_PRE_STARTUP = `(() => {
  const origAdd = window.addEventListener.bind(window);
  const origRemove = window.removeEventListener.bind(window);
  let first = null;
  window.addEventListener = function (type, listener, options) {
    if (type === 'unhandledrejection') {
      if (!first) {
        first = [listener, options];
      } else {
        window.addEventListener = origAdd;
        origRemove('unhandledrejection', first[0], first[1]);
        origAdd(type, listener, options);
        origAdd('unhandledrejection', first[0], first[1]);
        return;
      }
    }
    return origAdd(type, listener, options);
  };
})()`

function pageHtml(scenario: Scenario, fail: boolean): string {
  const preStartup =
    scenario.order === 'global-first' ? GLOBAL_FIRST_PRE_STARTUP : ''
  const prompt = scenario.beforeUnloadPrompt
    ? `window.addEventListener('beforeunload', (event) => { event.preventDefault(); event.returnValue = '' })`
    : ''
  const stop =
    scenario.stopAfterMs !== undefined
      ? `setTimeout(() => window.stop(), ${scenario.stopAfterMs})`
      : ''
  const trigger = fail
    ? `document.getElementById('go').addEventListener('click', () => { ${failureScript(scenario.failure)}; ${stop} })`
    : ''
  return `<!doctype html><html><head><meta charset="utf-8"><title>chunk reload</title></head>
<body><button id="go">go</button>
<script>${preStartup}</script>
<script src="/client.js"></script>
<script>${prompt}; ${trigger}</script>
</body></html>`
}

function readBody(request: IncomingMessage): Promise<string> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = []
    request.on('data', (chunk: Buffer) => chunks.push(chunk))
    request.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')))
    request.on('error', reject)
  })
}

function collectEnvelopeEvents(body: string): void {
  const lines = body.split('\n').filter(Boolean)
  for (let index = 1; index < lines.length; index += 2) {
    const header = JSON.parse(lines[index] ?? '{}') as { type?: string }
    if (header.type === 'event') {
      state.events.push(
        JSON.parse(lines[index + 1] ?? '{}') as Record<string, unknown>
      )
    }
  }
}

test.beforeAll(async () => {
  const result = await build({
    absWorkingDir: REPO_ROOT,
    entryPoints: ['instrumentation-client.ts'],
    bundle: true,
    write: false,
    format: 'iife',
    platform: 'browser',
    logLevel: 'error',
    plugins: [
      {
        // The Next.js client SDK wraps the React SDK, but its package entry
        // pulls in Node-only build helpers, so serve the locked React SDK it
        // delegates to plus the router hook the client module re-exports.
        name: 'sentry-nextjs-client',
        setup(pluginBuild) {
          pluginBuild.onResolve(
            { filter: new RegExp('^@sentry/nextjs$') },
            () => ({
              path: 'sentry-nextjs-client',
              namespace: 'sentry-nextjs-client'
            })
          )
          pluginBuild.onLoad(
            { filter: new RegExp('.*'), namespace: 'sentry-nextjs-client' },
            () => ({
              contents: `export * from '@sentry/react'\nexport function captureRouterTransitionStart() {}`,
              resolveDir: REPO_ROOT,
              loader: 'js'
            })
          )
        }
      }
    ],
    define: {
      // esbuild defines this one key itself for browser builds, so set it explicitly.
      'process.env.NODE_ENV': JSON.stringify('production'),
      'process.env': JSON.stringify({
        NODE_ENV: 'production',
        NEXT_PUBLIC_SENTRY_DSN: 'https://public@example.invalid/1',
        NEXT_PUBLIC_BUILD_SHA: BUILD_ID
      })
    }
  })
  bundle = result.outputFiles[0]?.text ?? ''
  expect(bundle.length).toBeGreaterThan(0)

  server = createServer(async (request, response) => {
    const url = new URL(request.url ?? '/', 'http://localhost')
    if (url.pathname === '/page') {
      state.pageHits += 1
      const isReload = state.pageHits > 1
      if (isReload && state.scenario.reloadDelayMs) {
        await new Promise((resolve) =>
          setTimeout(resolve, state.scenario.reloadDelayMs)
        )
      }
      response.writeHead(200, {
        'content-type': 'text/html',
        'cache-control': 'no-store'
      })
      response.end(
        pageHtml(
          state.scenario,
          !isReload || state.scenario.failAgainAfterReload === true
        )
      )
      return
    }
    if (url.pathname === '/client.js') {
      response.writeHead(200, { 'content-type': 'text/javascript' })
      response.end(bundle)
      return
    }
    if (url.pathname === '/monitoring' && request.method === 'POST') {
      collectEnvelopeEvents(await readBody(request))
      response.writeHead(200)
      response.end('{}')
      return
    }
    response.writeHead(404)
    response.end()
  })
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
})

test.afterAll(async () => {
  if (server) {
    await new Promise((resolve) => server.close(resolve))
  }
})

async function runScenario(page: Page, scenario: Scenario) {
  state.scenario = scenario
  state.pageHits = 0
  state.events = []
  const dialogs: string[] = []
  page.on('dialog', (dialog) => {
    dialogs.push(dialog.type())
    void dialog.dismiss()
  })
  await page.goto(`${origin}/page`)
  // The click gives the page the user activation a beforeunload prompt needs.
  await page.click('#go')
  return { dialogs }
}

function summary() {
  return state.events.map((event) => ({
    level: event.level,
    chunk_reload: (event.tags as Record<string, string> | undefined)
      ?.chunk_reload
  }))
}

// Messages are scrubbed, so the cause chain's types identify each event.
function typedSummary() {
  return state.events
    .map((event) => ({
      chunk_reload: (event.tags as Record<string, string> | undefined)
        ?.chunk_reload,
      types: (
        (event.exception as { values?: Array<{ type?: string }> } | undefined)
          ?.values ?? []
      ).map((value) => value.type)
    }))
    .sort((a, b) => a.types.length - b.types.length)
}

async function readGuard(page: Page): Promise<string | null> {
  return page.evaluate((key) => sessionStorage.getItem(key), GUARD_KEY)
}

test('global-first pre-startup puts the second rejection listener ahead of the first', async ({
  page
}) => {
  await page.goto(`${origin}/client.js`)
  const calls = await page.evaluate((preStartup) => {
    const seen: string[] = []
    ;(0, eval)(preStartup)
    window.addEventListener('unhandledrejection', () => seen.push('chunk'))
    window.addEventListener('unhandledrejection', () => seen.push('sdk'))
    window.dispatchEvent(
      new PromiseRejectionEvent('unhandledrejection', {
        promise: Promise.resolve(),
        reason: 'order probe'
      })
    )
    return seen
  }, GLOBAL_FIRST_PRE_STARTUP)
  expect(calls).toEqual(['sdk', 'chunk'])
})

for (const order of ['chunk-first', 'global-first'] as const) {
  test.describe(`${order} listener order`, () => {
    test('a fast successful reload sends nothing', async ({ page }) => {
      await runScenario(page, { order, failure: 'direct' })
      await expect.poll(() => state.pageHits).toBe(2)
      await page.waitForTimeout(SETTLE_MS)

      expect(state.events).toEqual([])
      expect(await readGuard(page)).toBe('1')
    })

    test('a slow successful reload that outlives the short fallback delay sends nothing', async ({
      page
    }) => {
      await runScenario(page, {
        order,
        failure: 'direct',
        reloadDelayMs: SLOW_RELOAD_MS
      })
      await expect.poll(() => state.pageHits).toBe(2)
      await page.waitForTimeout(SLOW_RELOAD_MS + SETTLE_MS)

      expect(state.events).toEqual([])
      expect(await readGuard(page)).toBe('1')
    })

    test('sibling chunk failures of one stale page send nothing when the slow reload succeeds', async ({
      page
    }) => {
      await runScenario(page, {
        order,
        failure: 'siblings',
        reloadDelayMs: SLOW_RELOAD_MS
      })
      await expect.poll(() => state.pageHits).toBe(2)
      await page.waitForTimeout(SLOW_RELOAD_MS + SETTLE_MS)

      expect(state.events).toEqual([])
      expect(await readGuard(page)).toBe('1')
    })

    for (const failure of ['direct', 'wrapped'] as const) {
      test(`a ${failure} chunk failure whose reload is cancelled at the prompt sends 1 error`, async ({
        page
      }) => {
        const { dialogs } = await runScenario(page, {
          order,
          failure,
          beforeUnloadPrompt: true
        })
        await expect.poll(() => dialogs).toEqual(['beforeunload'])
        await page.waitForTimeout(SETTLE_MS)

        expect(state.pageHits).toBe(1)
        expect(await readGuard(page)).toBe('1')
        expect(summary()).toEqual([
          { level: 'error', chunk_reload: 'suppressed' }
        ])
      })

      test(`a ${failure} chunk failure whose in-flight reload is stopped sends 1 error`, async ({
        page
      }) => {
        await runScenario(page, {
          order,
          failure,
          reloadDelayMs: SLOW_RELOAD_MS * 2,
          stopAfterMs: 300
        })
        await page.waitForTimeout(SETTLE_MS)

        expect(await readGuard(page)).toBe('1')
        expect(summary()).toEqual([
          { level: 'error', chunk_reload: 'suppressed' }
        ])
      })
    }

    test('sibling chunk failures whose in-flight reload is stopped send 1 error', async ({
      page
    }) => {
      await runScenario(page, {
        order,
        failure: 'siblings',
        reloadDelayMs: SLOW_RELOAD_MS * 2,
        stopAfterMs: 300
      })
      await page.waitForTimeout(SETTLE_MS)

      expect(await readGuard(page)).toBe('1')
      expect(summary()).toEqual([
        { level: 'error', chunk_reload: 'suppressed' }
      ])
    })

    test('an independent nested failure during a slow reload that succeeds sends only that error', async ({
      page
    }) => {
      await runScenario(page, {
        order,
        failure: 'independent-nested',
        reloadDelayMs: SLOW_RELOAD_MS
      })
      await expect.poll(() => state.pageHits).toBe(2)
      await page.waitForTimeout(SLOW_RELOAD_MS + SETTLE_MS)

      expect(await readGuard(page)).toBe('1')
      expect(typedSummary()).toEqual([
        {
          chunk_reload: 'suppressed',
          types: ['ChunkLoadError', 'Error', 'Error']
        }
      ])
    })

    test('an independent nested failure during a stopped reload sends it and the fallback once each', async ({
      page
    }) => {
      await runScenario(page, {
        order,
        failure: 'independent-nested',
        reloadDelayMs: SLOW_RELOAD_MS * 2,
        stopAfterMs: 300
      })
      await page.waitForTimeout(SETTLE_MS)

      expect(await readGuard(page)).toBe('1')
      expect(typedSummary()).toEqual([
        // The fallback for the failure that started the reload.
        { chunk_reload: 'suppressed', types: ['TypeError'] },
        {
          chunk_reload: 'suppressed',
          types: ['ChunkLoadError', 'Error', 'Error']
        }
      ])
    })

    test('a genuinely unhandled nested chunk failure sends 1 error and does not reload', async ({
      page
    }) => {
      await runScenario(page, { order, failure: 'nested' })
      await page.waitForTimeout(SETTLE_MS)

      expect(state.pageHits).toBe(1)
      expect(await readGuard(page)).toBeNull()
      expect(summary()).toEqual([{ level: 'error', chunk_reload: undefined }])
    })

    test('reloads once per build and reports the repeat failure once', async ({
      page
    }) => {
      await runScenario(page, {
        order,
        failure: 'direct',
        failAgainAfterReload: true
      })
      await expect.poll(() => state.pageHits).toBe(2)
      await page.click('#go')
      await page.waitForTimeout(SETTLE_MS)

      expect(state.pageHits).toBe(2)
      expect(summary()).toEqual([
        { level: 'error', chunk_reload: 'suppressed' }
      ])
    })
  })
}

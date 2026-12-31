import {
  afterAll,
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi
} from 'vitest'

// Drives the real client module and the locked Sentry SDK's own global
// rejection handler (not a hand-set mechanism) in both listener orders.
// Sentry registers its global rejection handler via addEventListener after
// initChunkReloadListeners(); for global-first, move the chunk listener behind
// the SDK listener so native dispatch runs the SDK first. The native browser
// spec covers the same orders in Chromium.

const { sentEvents, processedOrder, sdkInitState } = vi.hoisted(() => ({
  sentEvents: [] as Array<Record<string, unknown>>,
  processedOrder: [] as string[],
  sdkInitState: { active: false }
}))

vi.mock('@sentry/nextjs', async () => {
  const actual =
    await vi.importActual<typeof import('@sentry/react')>('@sentry/react')
  return {
    ...actual,
    captureRouterTransitionStart: vi.fn(),
    init: (options: Parameters<typeof actual.init>[0]) => {
      sdkInitState.active = true
      try {
        return actual.init({
          ...options,
          transport: () => ({
            send: async (envelope) => {
              for (const item of envelope[1]) {
                if (
                  Array.isArray(item) &&
                  item[0] &&
                  typeof item[0] === 'object' &&
                  (item[0] as { type?: unknown }).type === 'event' &&
                  item[1] &&
                  typeof item[1] === 'object'
                ) {
                  sentEvents.push(item[1] as Record<string, unknown>)
                }
              }
              return { statusCode: 200 }
            },
            flush: async () => true
          })
        })
      } finally {
        sdkInitState.active = false
      }
    }
  }
})

type ListenerOrder = 'chunk-first' | 'global-first'
type ReloadBehaviour =
  | 'no-navigation-api'
  | 'navigation-started'
  | 'navigation-cancelled-synchronously'

const BUILD = 'build-order-test'
const GUARD_KEY = `tacticus_chunk_reload_${BUILD}`

describe('chunk reload telemetry at the window event boundary', () => {
  type TrackedListener = [
    string,
    EventListenerOrEventListenerObject,
    boolean | AddEventListenerOptions | undefined
  ]
  const originalLocation = window.location
  const originalAddEventListener = window.addEventListener.bind(window)
  const originalRemoveEventListener = window.removeEventListener.bind(window)
  const appListeners: TrackedListener[] = []
  // Sentry's global instrumentation registers window listeners once per process
  // via maybeInstrument(); keep them across tests and remove them in afterAll.
  const sdkListeners: TrackedListener[] = []
  let reloadMock: ReturnType<typeof vi.fn>
  let navigateController: AbortController | null = null
  let cancelPendingFallback: (() => void) | undefined

  beforeEach(() => {
    vi.resetModules()
    delete (globalThis as { __SENTRY__?: unknown }).__SENTRY__
    sentEvents.length = 0
    processedOrder.length = 0
    sessionStorage.clear()
    // Track window listeners so app listeners are removed between tests while
    // Sentry's one-time global instrumentation listeners stay registered.
    vi.spyOn(window, 'addEventListener').mockImplementation(
      (type: string, listener: EventListenerOrEventListenerObject, opts) => {
        const target = sdkInitState.active ? sdkListeners : appListeners
        target.push([type, listener, opts])
        originalAddEventListener(type, listener, opts)
      }
    )
    reloadMock = vi.fn()
    Object.defineProperty(window, 'location', {
      configurable: true,
      value: { ...originalLocation, reload: reloadMock }
    })
    vi.stubEnv('NODE_ENV', 'production')
    vi.stubEnv('NEXT_PUBLIC_SENTRY_DSN', 'https://public@example.invalid/1')
    vi.stubEnv('NEXT_PUBLIC_BUILD_SHA', BUILD)
  })

  afterEach(async () => {
    cancelPendingFallback?.()
    cancelPendingFallback = undefined
    vi.useRealTimers()
    const sentry = await import('@sentry/nextjs')
    await sentry.getClient()?.close(0)
    vi.mocked(window.addEventListener).mockRestore()
    for (const [type, listener, opts] of appListeners.splice(0)) {
      originalRemoveEventListener(type, listener, opts)
    }
    delete (window as { navigation?: unknown }).navigation
    navigateController = null
    vi.unstubAllEnvs()
    Object.defineProperty(window, 'location', {
      configurable: true,
      value: originalLocation
    })
  })

  afterAll(() => {
    for (const [type, listener, opts] of sdkListeners.splice(0)) {
      originalRemoveEventListener(type, listener, opts)
    }
  })

  function installReloadBehaviour(behaviour: ReloadBehaviour) {
    if (behaviour === 'no-navigation-api') {
      return
    }
    const navigation = new EventTarget()
    Object.defineProperty(window, 'navigation', {
      configurable: true,
      value: navigation
    })
    // location.reload() fires a reload navigate event synchronously; a
    // dismissed beforeunload prompt aborts its signal before reload() returns.
    reloadMock.mockImplementation(() => {
      navigateController = new AbortController()
      const event = new Event('navigate')
      Object.assign(event, {
        navigationType: 'reload',
        signal: navigateController.signal
      })
      navigation.dispatchEvent(event)
      if (behaviour === 'navigation-cancelled-synchronously') {
        navigateController.abort()
      }
    })
  }

  async function loadClient(order: ListenerOrder) {
    await import('@/instrumentation-client')
    const appRejectionListeners = appListeners.filter(
      ([type]) => type === 'unhandledrejection'
    )
    const sdkRejectionListeners = sdkListeners.filter(
      ([type]) => type === 'unhandledrejection'
    )
    expect(appRejectionListeners.length).toBeGreaterThanOrEqual(1)
    expect(sdkRejectionListeners.length).toBeGreaterThanOrEqual(1)
    const trailing =
      order === 'chunk-first' ? sdkRejectionListeners : appRejectionListeners
    for (const [type, listener, opts] of trailing) {
      originalRemoveEventListener(type, listener, opts)
      originalAddEventListener(type, listener, opts)
    }
    const sentry = await import('@sentry/nextjs')
    const chunkReload = await import('@/app/lib/client/chunk-reload')
    cancelPendingFallback = chunkReload.cancelUnrecoveredReloadFallback
    sentry.addEventProcessor((event) => {
      const tagged = Boolean(
        (event.tags as Record<string, unknown> | undefined)?.chunk_reload
      )
      processedOrder.push(tagged ? 'tagged' : 'global')
      return event
    })
    return { sentry, chunkReload }
  }

  function dispatchRejection(reason: unknown) {
    const event = new Event('unhandledrejection')
    Object.defineProperty(event, 'reason', { value: reason })
    window.dispatchEvent(event)
  }

  function staleChunkError(name = 'stale') {
    return new TypeError(
      `Failed to fetch dynamically imported module: https://app.example.test/_next/static/chunks/${name}.js`
    )
  }

  async function settle(ms: number) {
    await vi.advanceTimersByTimeAsync(ms)
  }

  async function flushReal(sentry: typeof import('@sentry/nextjs')) {
    vi.useRealTimers()
    await sentry.flush(1000)
  }

  function summary() {
    return sentEvents.map((event) => ({
      level: event.level,
      chunk_reload: (event.tags as Record<string, string> | undefined)
        ?.chunk_reload
    }))
  }

  describe.each<ListenerOrder>(['chunk-first', 'global-first'])(
    '%s',
    (order) => {
      it('actually runs the expected listener first', async () => {
        vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
        const { sentry } = await loadClient(order)
        dispatchRejection(staleChunkError())
        window.dispatchEvent(new Event('pagehide'))
        await settle(10)
        await flushReal(sentry)

        expect(processedOrder[0]).toBe(
          order === 'global-first' ? 'global' : 'tagged'
        )
      })

      it('stays silent when a fast reload unloads the page', async () => {
        vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
        const { sentry } = await loadClient(order)
        dispatchRejection(staleChunkError())
        expect(reloadMock).toHaveBeenCalledTimes(1)
        await settle(10)
        window.dispatchEvent(new Event('pagehide'))
        await settle(60_000)
        await flushReal(sentry)

        expect(sentEvents).toHaveLength(0)
      })

      it('stays silent when a started reload keeps the old document past the short fallback delay', async () => {
        installReloadBehaviour('navigation-started')
        vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
        const { sentry, chunkReload } = await loadClient(order)
        dispatchRejection(staleChunkError())
        expect(reloadMock).toHaveBeenCalledTimes(1)
        // The new document's response arrives 2.35s later.
        await settle(2350)
        expect(sentEvents).toHaveLength(0)
        expect(chunkReload.UNRECOVERED_RELOAD_FALLBACK_MS).toBeLessThan(2350)
        window.dispatchEvent(new Event('pagehide'))
        await settle(chunkReload.STARTED_RELOAD_FALLBACK_MS * 2)
        await flushReal(sentry)

        expect(sentEvents).toHaveLength(0)
      })

      it('reports a started reload that never commits after the long delay', async () => {
        installReloadBehaviour('navigation-started')
        vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
        const { sentry, chunkReload } = await loadClient(order)
        dispatchRejection(staleChunkError())
        await settle(chunkReload.STARTED_RELOAD_FALLBACK_MS - 1)
        expect(processedOrder.filter((entry) => entry === 'tagged')).toEqual(
          order === 'chunk-first' ? ['tagged'] : []
        )
        await settle(1)
        await flushReal(sentry)
        expect(summary()).toEqual([
          { level: 'error', chunk_reload: 'suppressed' }
        ])
      })

      it('reports a started reload aborted later (window.stop) once, only after the short delay', async () => {
        installReloadBehaviour('navigation-started')
        vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
        const { sentry, chunkReload } = await loadClient(order)
        dispatchRejection(staleChunkError())
        await settle(500)
        const capturesBeforeAbort = processedOrder.length
        navigateController?.abort()
        // A superseding navigation gets the short delay to unload the page.
        await settle(chunkReload.UNRECOVERED_RELOAD_FALLBACK_MS - 1)
        expect(processedOrder).toHaveLength(capturesBeforeAbort)
        await settle(1)
        expect(processedOrder).toHaveLength(capturesBeforeAbort + 1)
        await settle(chunkReload.STARTED_RELOAD_FALLBACK_MS * 2)
        expect(processedOrder).toHaveLength(capturesBeforeAbort + 1)
        await flushReal(sentry)

        expect(summary()).toEqual([
          { level: 'error', chunk_reload: 'suppressed' }
        ])
      })

      it('stays silent when an aborted reload is superseded by a navigation that unloads the page', async () => {
        installReloadBehaviour('navigation-started')
        vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
        const { sentry, chunkReload } = await loadClient(order)
        dispatchRejection(staleChunkError())
        await settle(500)
        const capturesBeforeAbort = processedOrder.length
        navigateController?.abort()
        await settle(100)
        window.dispatchEvent(new Event('pagehide'))
        await settle(chunkReload.STARTED_RELOAD_FALLBACK_MS * 2)
        expect(processedOrder).toHaveLength(capturesBeforeAbort)
        await flushReal(sentry)

        expect(sentEvents).toHaveLength(0)
      })

      it('stays silent when the reload signal aborts after the page has already been hidden', async () => {
        installReloadBehaviour('navigation-started')
        vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
        const { sentry, chunkReload } = await loadClient(order)
        dispatchRejection(staleChunkError())
        await settle(500)
        const capturesBeforeHide = processedOrder.length
        window.dispatchEvent(new Event('pagehide'))
        navigateController?.abort()
        await settle(chunkReload.STARTED_RELOAD_FALLBACK_MS * 2)
        expect(processedOrder).toHaveLength(capturesBeforeHide)
        await flushReal(sentry)

        expect(sentEvents).toHaveLength(0)
      })

      describe.each([
        ['direct', () => staleChunkError('direct')],
        [
          'single-cause-wrapped lazy import',
          () =>
            new Error('Lazy route failed to load', {
              cause: staleChunkError('wrapped')
            })
        ]
      ] as const)('%s chunk failure', (_label, makeError) => {
        it('reports exactly 1 error when the reload is cancelled before it starts', async () => {
          installReloadBehaviour('navigation-cancelled-synchronously')
          vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
          const { sentry, chunkReload } = await loadClient(order)
          dispatchRejection(makeError())
          // Reported at once as the session's suppressed reload, not after
          // the unrecovered fallback delay.
          await settle(10)
          const capturesAtOnce = processedOrder.length
          expect(capturesAtOnce).toBe(1)
          // One clock throughout, so a fallback scheduled anyway would fire here.
          await settle(chunkReload.STARTED_RELOAD_FALLBACK_MS * 2)
          expect(processedOrder).toHaveLength(capturesAtOnce)
          await flushReal(sentry)

          expect(reloadMock).toHaveBeenCalledTimes(1)
          expect(sessionStorage.getItem(GUARD_KEY)).toBe('1')
          expect(summary()).toEqual([
            { level: 'error', chunk_reload: 'suppressed' }
          ])
        })

        it('reports exactly 1 error when a browser without the Navigation API never unloads', async () => {
          installReloadBehaviour('no-navigation-api')
          vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
          const { sentry, chunkReload } = await loadClient(order)
          dispatchRejection(makeError())
          await settle(chunkReload.UNRECOVERED_RELOAD_FALLBACK_MS)
          await settle(60_000)
          await flushReal(sentry)

          expect(reloadMock).toHaveBeenCalledTimes(1)
          expect(sessionStorage.getItem(GUARD_KEY)).toBe('1')
          expect(summary()).toEqual([
            { level: 'error', chunk_reload: 'suppressed' }
          ])
        })
      })

      it('reports a genuinely unhandled nested chunk failure once without reloading', async () => {
        vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
        const { sentry } = await loadClient(order)
        const inner = staleChunkError('nested')
        inner.name = 'ChunkLoadError'
        const nested = new Error('Outer failure', {
          cause: new Error('Middle wrapper', { cause: inner })
        })
        dispatchRejection(nested)
        await settle(60_000)
        await flushReal(sentry)

        expect(reloadMock).not.toHaveBeenCalled()
        expect(summary()).toEqual([{ level: 'error', chunk_reload: undefined }])
      })

      it('stays silent when sibling chunks of the same stale page fail before a slow reload succeeds', async () => {
        installReloadBehaviour('navigation-started')
        vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
        const { sentry, chunkReload } = await loadClient(order)
        dispatchRejection(staleChunkError('route-a'))
        dispatchRejection(staleChunkError('route-b'))
        await settle(500)
        dispatchRejection(
          new Error('Lazy route failed to load', {
            cause: staleChunkError('route-c')
          })
        )
        await settle(2350)
        window.dispatchEvent(new Event('pagehide'))
        await settle(chunkReload.STARTED_RELOAD_FALLBACK_MS * 2)
        await flushReal(sentry)

        expect(reloadMock).toHaveBeenCalledTimes(1)
        expect(sentEvents).toHaveLength(0)
      })

      it('reports sibling chunk failures once via the fallback, then reports a failure after it again', async () => {
        installReloadBehaviour('navigation-started')
        vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
        const { sentry, chunkReload } = await loadClient(order)
        dispatchRejection(staleChunkError('route-a'))
        dispatchRejection(staleChunkError('route-b'))
        await settle(500)
        navigateController?.abort()
        await settle(chunkReload.UNRECOVERED_RELOAD_FALLBACK_MS)
        // Once the fallback has reported, a later failure is reported again.
        dispatchRejection(staleChunkError('route-c'))
        await settle(chunkReload.STARTED_RELOAD_FALLBACK_MS * 2)
        await flushReal(sentry)

        expect(reloadMock).toHaveBeenCalledTimes(1)
        expect(summary()).toEqual([
          { level: 'error', chunk_reload: 'suppressed' },
          { level: 'error', chunk_reload: 'suppressed' }
        ])
      })

      it('keeps the original cause chain in a wrapped failure reported after an unrecovered reload', async () => {
        installReloadBehaviour('no-navigation-api')
        vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
        const { sentry, chunkReload } = await loadClient(order)
        dispatchRejection(
          new Error('Lazy route failed to load', {
            cause: staleChunkError('wrapped-chain')
          })
        )
        await settle(chunkReload.UNRECOVERED_RELOAD_FALLBACK_MS)
        await settle(60_000)
        await flushReal(sentry)

        expect(sentEvents).toHaveLength(1)
        const exceptions = (
          sentEvents[0]!.exception as { values?: unknown[] } | undefined
        )?.values
        expect(exceptions).toHaveLength(2)
      })

      function independentNestedChunkError() {
        const inner = staleChunkError('independent-nested')
        inner.name = 'ChunkLoadError'
        return new Error('Independent outer failure', {
          cause: new Error('Independent middle wrapper', { cause: inner })
        })
      }

      function reportedEvents() {
        return sentEvents.map((event) => {
          const values =
            (
              event.exception as
                { values?: Array<{ type?: string }> } | undefined
            )?.values ?? []
          // Messages are scrubbed, so the cause chain's types identify the event.
          return {
            chunk_reload: (event.tags as Record<string, string> | undefined)
              ?.chunk_reload,
            types: values.map((value) => value.type)
          }
        })
      }

      for (const timing of ['with', 'after'] as const) {
        it(`reports an independent nested failure raised ${timing} the first failure while a reload that succeeds is pending`, async () => {
          installReloadBehaviour('navigation-started')
          vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
          const { sentry, chunkReload } = await loadClient(order)
          dispatchRejection(staleChunkError('first-of-page'))
          if (timing === 'after') await settle(300)
          // A recognized sibling chunk failure stays covered by the reload.
          dispatchRejection(staleChunkError('recognized-sibling'))
          dispatchRejection(independentNestedChunkError())
          expect(chunkReload.isChunkReloadInFlight()).toBe(true)
          await settle(2350)
          window.dispatchEvent(new Event('pagehide'))
          await settle(chunkReload.STARTED_RELOAD_FALLBACK_MS * 2)
          await flushReal(sentry)

          expect(reloadMock).toHaveBeenCalledTimes(1)
          expect(reportedEvents()).toEqual([
            {
              chunk_reload: 'suppressed',
              types: ['ChunkLoadError', 'Error', 'Error']
            }
          ])
        })

        it(`reports an independent nested failure raised ${timing} the first failure and the stopped reload's fallback once each`, async () => {
          installReloadBehaviour('navigation-started')
          vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
          const { sentry, chunkReload } = await loadClient(order)
          dispatchRejection(staleChunkError('first-of-page'))
          if (timing === 'after') await settle(300)
          dispatchRejection(staleChunkError('recognized-sibling'))
          dispatchRejection(independentNestedChunkError())
          await settle(10)
          // window.stop() aborts the in-flight reload; the page stays.
          navigateController?.abort()
          await settle(chunkReload.UNRECOVERED_RELOAD_FALLBACK_MS)
          await settle(chunkReload.STARTED_RELOAD_FALLBACK_MS * 2)
          await flushReal(sentry)

          expect(reloadMock).toHaveBeenCalledTimes(1)
          expect(
            reportedEvents().sort((a, b) => a.types.length - b.types.length)
          ).toEqual([
            // The stopped reload's fallback for the failure that started it.
            { chunk_reload: 'suppressed', types: ['TypeError'] },
            {
              chunk_reload: 'suppressed',
              types: ['ChunkLoadError', 'Error', 'Error']
            }
          ])
        })
      }

      it('reloads once per build and reports the repeat failure once', async () => {
        vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
        const { sentry } = await loadClient(order)
        dispatchRejection(staleChunkError('first'))
        window.dispatchEvent(new Event('pagehide'))
        await settle(10)
        dispatchRejection(staleChunkError('second'))
        await settle(60_000)
        await flushReal(sentry)

        expect(reloadMock).toHaveBeenCalledTimes(1)
        expect(summary()).toEqual([
          { level: 'error', chunk_reload: 'suppressed' }
        ])
      })
    }
  )
})

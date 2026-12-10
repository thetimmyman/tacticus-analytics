import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const { sentEvents } = vi.hoisted(() => ({
  sentEvents: [] as Array<Record<string, unknown>>
}))

vi.mock('@sentry/nextjs', async () => {
  const actual =
    await vi.importActual<typeof import('@sentry/react')>('@sentry/react')
  return {
    ...actual,
    captureRouterTransitionStart: vi.fn(),
    init: (options: Parameters<typeof actual.init>[0]) =>
      actual.init({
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
  }
})

describe('instrumentation-client + Sentry SDK chunk telemetry integration', () => {
  const originalLocation = window.location
  let reloadMock: ReturnType<typeof vi.fn>
  let cleanupListeners: (() => void) | undefined
  let cancelPendingFallback: (() => void) | undefined

  beforeEach(() => {
    vi.resetModules()
    // Fresh SDK carrier so event processors from earlier tests cannot reorder this one.
    delete (globalThis as { __SENTRY__?: unknown }).__SENTRY__
    sentEvents.length = 0
    sessionStorage.clear()
    reloadMock = vi.fn()
    Object.defineProperty(window, 'location', {
      configurable: true,
      value: { ...originalLocation, reload: reloadMock }
    })
    vi.stubEnv('NODE_ENV', 'production')
    vi.stubEnv('NEXT_PUBLIC_SENTRY_DSN', 'https://public@example.invalid/1')
    vi.stubEnv('NEXT_PUBLIC_BUILD_SHA', 'build-sdk-test')
  })

  afterEach(async () => {
    // Each test loads a fresh module instance whose import-time listeners stay
    // on window, so a dispatched event can schedule fallbacks in several
    // instances. pagehide cancels all of them before the next test's client.
    cancelPendingFallback?.()
    cancelPendingFallback = undefined
    window.dispatchEvent(new Event('pagehide'))
    cleanupListeners?.()
    cleanupListeners = undefined
    const sentry = await import('@sentry/nextjs')
    await sentry.getClient()?.close(0)
    vi.unstubAllEnvs()
    Object.defineProperty(window, 'location', {
      configurable: true,
      value: originalLocation
    })
  })

  async function loadClientModules() {
    const instrumentation = await import('@/instrumentation-client')
    const chunkReload = await import('@/app/lib/client/chunk-reload')
    const sentry = await import('@sentry/nextjs')
    cleanupListeners = chunkReload.initChunkReloadListeners()
    cancelPendingFallback = chunkReload.cancelUnrecoveredReloadFallback
    return { instrumentation, chunkReload, sentry }
  }

  // A repeat failure is reported once the first reload's document is gone: in
  // the reloaded page no fallback is pending. While a reload is still in flight,
  // further failures are covered by its fallback (see the window-order tests).
  function endReloadInFlight() {
    window.dispatchEvent(new Event('pagehide'))
  }

  it('stays silent when a global capture precedes a successful reload and delivers 1 error on suppressed reload', async () => {
    const { chunkReload, sentry } = await loadClientModules()

    const firstChunkError = new Error(
      'Failed to load chunk /_next/static/chunks/page.js'
    )
    firstChunkError.name = 'ChunkLoadError'

    // Simulate Sentry globalHandlers firing first before any reload guard is set.
    sentry.withScope((scope) => {
      scope.addEventProcessor((event) => {
        if (event.exception?.values?.[0]) {
          event.exception.values[0].mechanism = {
            type: 'auto.browser.global_handlers.onunhandledrejection',
            handled: false
          }
        }
        return event
      })
      sentry.captureException(firstChunkError)
    })
    expect(chunkReload.handleChunkLoadError(firstChunkError)).toBe('attempted')

    await sentry.flush(1000)

    expect(reloadMock).toHaveBeenCalledTimes(1)
    // The global capture waits for the handler's decision; a reload is not an error.
    expect(sentEvents).toHaveLength(0)

    endReloadInFlight()
    // Repeat failure in the same session is suppressed and must still report 1 error event.
    sentEvents.length = 0
    const secondChunkError = new Error(
      'Failed to load chunk /_next/static/chunks/page.js'
    )
    secondChunkError.name = 'ChunkLoadError'

    sentry.withScope((scope) => {
      scope.addEventProcessor((event) => {
        if (event.exception?.values?.[0]) {
          event.exception.values[0].mechanism = {
            type: 'auto.browser.global_handlers.onerror',
            handled: false
          }
        }
        return event
      })
      sentry.captureException(secondChunkError)
    })
    expect(chunkReload.handleChunkLoadError(secondChunkError)).toBe(
      'suppressed'
    )

    await sentry.flush(1000)

    expect(reloadMock).toHaveBeenCalledTimes(1)
    expect(sentEvents).toHaveLength(1)
    expect(sentEvents[0]?.level).toBe('error')
    expect((sentEvents[0]?.tags as Record<string, string>)?.chunk_reload).toBe(
      'suppressed'
    )
  })

  it('drops attempted window error reloads and delivers 1 suppressed error on repeat failure through the real SDK client', async () => {
    const { sentry } = await loadClientModules()

    const firstError = new TypeError('Importing a module script failed.')
    window.dispatchEvent(new ErrorEvent('error', { error: firstError }))
    await sentry.flush(1000)

    expect(reloadMock).toHaveBeenCalledTimes(1)
    expect(sentEvents).toHaveLength(0)

    endReloadInFlight()
    sentEvents.length = 0
    const secondError = new TypeError('Importing a module script failed.')
    window.dispatchEvent(new ErrorEvent('error', { error: secondError }))
    await sentry.flush(1000)

    expect(reloadMock).toHaveBeenCalledTimes(1)
    expect(sentEvents).toHaveLength(1)
    expect(sentEvents[0]?.level).toBe('error')
    expect((sentEvents[0]?.tags as Record<string, string>)?.chunk_reload).toBe(
      'suppressed'
    )
  })

  it('deduplicates global-handler captures after handleChunkLoadError even for non-Error string rejections', async () => {
    const { chunkReload, sentry } = await loadClientModules()
    const rawRejection =
      'Failed to fetch dynamically imported module: https://app.example.test/_next/static/chunks/app.js'

    expect(chunkReload.handleChunkLoadError(rawRejection)).toBe('attempted')

    sentry.withScope((scope) => {
      scope.addEventProcessor((event) => {
        if (event.exception?.values?.[0]) {
          event.exception.values[0].mechanism = {
            type: 'auto.browser.global_handlers.onunhandledrejection',
            handled: false
          }
        }
        return event
      })
      sentry.captureException(rawRejection)
    })

    await sentry.flush(1000)

    expect(sentEvents).toHaveLength(0)
  })

  it('drops attempted reload telemetry and preserves 1 error on suppressed reload when an async event processor defers global-handler beforeSend past handleChunkLoadError', async () => {
    const { chunkReload, sentry } = await loadClientModules()
    sentry.addEventProcessor((event) => Promise.resolve(event))

    const firstChunkError = new Error(
      'Failed to load chunk /_next/static/chunks/async-page.js'
    )
    firstChunkError.name = 'ChunkLoadError'

    sentry.withScope((scope) => {
      scope.addEventProcessor((event) => {
        if (event.exception?.values?.[0]) {
          event.exception.values[0].mechanism = {
            type: 'auto.browser.global_handlers.onunhandledrejection',
            handled: false
          }
        }
        return event
      })
      sentry.captureException(firstChunkError)
    })
    expect(chunkReload.handleChunkLoadError(firstChunkError)).toBe('attempted')

    await sentry.flush(1000)

    expect(reloadMock).toHaveBeenCalledTimes(1)
    expect(sentEvents).toHaveLength(0)

    endReloadInFlight()
    sentEvents.length = 0
    const secondChunkError = new Error(
      'Failed to load chunk /_next/static/chunks/async-page.js'
    )
    secondChunkError.name = 'ChunkLoadError'

    sentry.withScope((scope) => {
      scope.addEventProcessor((event) => {
        if (event.exception?.values?.[0]) {
          event.exception.values[0].mechanism = {
            type: 'auto.browser.global_handlers.onerror',
            handled: false
          }
        }
        return event
      })
      sentry.captureException(secondChunkError)
    })
    expect(chunkReload.handleChunkLoadError(secondChunkError)).toBe(
      'suppressed'
    )

    await sentry.flush(1000)

    expect(reloadMock).toHaveBeenCalledTimes(1)
    expect(sentEvents).toHaveLength(1)
    expect(sentEvents[0]?.level).toBe('error')
    expect((sentEvents[0]?.tags as Record<string, string>)?.chunk_reload).toBe(
      'suppressed'
    )
  })

  it('stays silent for a plain-object rejection captured globally before the handler in the same task and reports 1 error on repeat', async () => {
    const { chunkReload, sentry } = await loadClientModules()
    sentry.addEventProcessor((event) => Promise.resolve(event))
    const captureGlobal = (rejection: unknown) => {
      sentry.withScope((scope) => {
        scope.addEventProcessor((event) => {
          if (event.exception?.values?.[0]) {
            event.exception.values[0].mechanism = {
              type: 'auto.browser.global_handlers.onunhandledrejection',
              handled: false
            }
          }
          return event
        })
        sentry.captureException(rejection)
      })
    }

    const rejection = {
      name: 'ChunkLoadError',
      message: 'Failed to load chunk /_next/static/chunks/object.js'
    }
    captureGlobal(rejection)
    expect(chunkReload.handleChunkLoadError(rejection)).toBe('attempted')
    await sentry.flush(1000)

    expect(sentEvents).toHaveLength(0)

    endReloadInFlight()
    const repeat = {
      name: 'ChunkLoadError',
      message: 'Failed to load chunk /_next/static/chunks/object.js'
    }
    captureGlobal(repeat)
    expect(chunkReload.handleChunkLoadError(repeat)).toBe('suppressed')
    await sentry.flush(1000)

    expect(sentEvents).toHaveLength(1)
    expect(sentEvents[0]?.level).toBe('error')
    expect((sentEvents[0]?.tags as Record<string, string>)?.chunk_reload).toBe(
      'suppressed'
    )
  })

  it('preserves a global capture once when no handler decided it within the task, without a duplicate from a late handler', async () => {
    const { chunkReload, sentry } = await loadClientModules()
    const rejection = {
      name: 'ChunkLoadError',
      message: 'Failed to load chunk /_next/static/chunks/late.js'
    }
    sentry.withScope((scope) => {
      scope.addEventProcessor((event) => {
        if (event.exception?.values?.[0]) {
          event.exception.values[0].mechanism = {
            type: 'auto.browser.global_handlers.onunhandledrejection',
            handled: false
          }
        }
        return event
      })
      sentry.captureException(rejection)
    })
    await sentry.flush(1000)
    expect(sentEvents).toHaveLength(1)
    expect(sentEvents[0]?.level).toBe('error')

    expect(chunkReload.handleChunkLoadError(rejection)).toBe('attempted')
    // The failure is already reported, so the unrecovered fallback must not add one.
    await new Promise((resolve) =>
      setTimeout(resolve, chunkReload.UNRECOVERED_RELOAD_FALLBACK_MS + 100)
    )
    await sentry.flush(1000)
    expect(sentEvents).toHaveLength(1)
  })

  it('deduplicates a global string rejection delayed beyond the handler capture', async () => {
    const { chunkReload, sentry } = await loadClientModules()
    const rejection = 'Failed to load chunk /_next/static/chunks/delayed.js'

    const captureDelayedGlobal = () => {
      sentry.withScope((scope) => {
        scope.addEventProcessor(async (event) => {
          if (event.exception?.values?.[0]) {
            event.exception.values[0].mechanism = {
              type: 'auto.browser.global_handlers.onunhandledrejection',
              handled: false
            }
          }
          await new Promise((resolve) => setTimeout(resolve, 100))
          return event
        })
        sentry.captureException(rejection)
      })
    }

    captureDelayedGlobal()
    expect(chunkReload.handleChunkLoadError(rejection)).toBe('attempted')
    await sentry.flush(1000)

    expect(sentEvents).toHaveLength(0)

    endReloadInFlight()
    // A second delayed occurrence is suppressed and must deliver exactly 1 error (not 2).
    captureDelayedGlobal()
    expect(chunkReload.handleChunkLoadError(rejection)).toBe('suppressed')
    await sentry.flush(1000)

    expect(sentEvents).toHaveLength(1)
    expect(sentEvents[0]?.level).toBe('error')
    expect((sentEvents[0]?.tags as Record<string, string>)?.chunk_reload).toBe(
      'suppressed'
    )
  })

  it('deduplicates global-handler captures after handleChunkLoadError even for non-Error string rejections under async event processors', async () => {
    const { chunkReload, sentry } = await loadClientModules()
    sentry.addEventProcessor((event) => Promise.resolve(event))

    const rawRejection =
      'Failed to fetch dynamically imported module: https://app.example.test/_next/static/chunks/async-app.js'

    const captureGlobal = () => {
      sentry.withScope((scope) => {
        scope.addEventProcessor((event) => {
          if (event.exception?.values?.[0]) {
            event.exception.values[0].mechanism = {
              type: 'auto.browser.global_handlers.onunhandledrejection',
              handled: false
            }
          }
          return event
        })
        sentry.captureException(rawRejection)
      })
    }

    expect(chunkReload.handleChunkLoadError(rawRejection)).toBe('attempted')
    captureGlobal()
    await sentry.flush(1000)

    expect(sentEvents).toHaveLength(0)

    endReloadInFlight()
    // Repeat suppressed occurrence must deduplicate to exactly 1 error event.
    expect(chunkReload.handleChunkLoadError(rawRejection)).toBe('suppressed')
    captureGlobal()
    await sentry.flush(1000)

    expect(sentEvents).toHaveLength(1)
    expect(sentEvents[0]?.level).toBe('error')
    expect((sentEvents[0]?.tags as Record<string, string>)?.chunk_reload).toBe(
      'suppressed'
    )
  })

  it('drops attempted telemetry and preserves 1 suppressed error across concurrent same-text string failures when global processing finishes before delayed tagged processing', async () => {
    const { chunkReload, sentry } = await loadClientModules()
    sentry.addEventProcessor(async (event) => {
      if ((event.tags as Record<string, unknown> | undefined)?.chunk_reload) {
        await new Promise((resolve) => setTimeout(resolve, 80))
      }
      return event
    })

    const repeatedMessage =
      'Failed to load chunk /_next/static/chunks/concurrent-shared.js'

    const captureGlobalRejection = (reason: unknown) => {
      sentry.withScope((scope) => {
        scope.addEventProcessor((event) => {
          if (event.exception?.values?.[0]) {
            event.exception.values[0].mechanism = {
              type: 'auto.browser.global_handlers.onunhandledrejection',
              handled: false
            }
          }
          return event
        })
        sentry.captureException(reason)
      })
    }

    expect(chunkReload.handleChunkLoadError(repeatedMessage)).toBe('attempted')
    endReloadInFlight()
    expect(chunkReload.handleChunkLoadError(repeatedMessage)).toBe('suppressed')
    captureGlobalRejection(repeatedMessage)
    captureGlobalRejection(repeatedMessage)

    await sentry.flush(1000)

    expect(reloadMock).toHaveBeenCalledTimes(1)
    expect(sentEvents).toHaveLength(1)
    expect(sentEvents[0]?.level).toBe('error')
    expect((sentEvents[0]?.tags as Record<string, string>)?.chunk_reload).toBe(
      'suppressed'
    )
  })

  it('preserves per-occurrence outcomes under out-of-order tagged/global completion and concurrent plain-object rejections', async () => {
    const { chunkReload, sentry } = await loadClientModules()
    let globalCallIndex = 0
    sentry.addEventProcessor(async (event) => {
      const tag = (event.tags as Record<string, unknown> | undefined)
        ?.chunk_reload
      if (tag === 'attempted') {
        await new Promise((resolve) => setTimeout(resolve, 60))
      } else if (tag === 'suppressed') {
        await new Promise((resolve) => setTimeout(resolve, 25))
      }
      return event
    })

    const captureDelayedGlobal = (reason: unknown, delayMs: number) => {
      sentry.withScope((scope) => {
        scope.addEventProcessor(async (event) => {
          if (event.exception?.values?.[0]) {
            event.exception.values[0].mechanism = {
              type: 'auto.browser.global_handlers.onunhandledrejection',
              handled: false
            }
          }
          await new Promise((resolve) => setTimeout(resolve, delayMs))
          return event
        })
        sentry.captureException(reason)
      })
    }

    const message =
      'Failed to load chunk /_next/static/chunks/interleaved-shared.js'
    expect(chunkReload.handleChunkLoadError(message)).toBe('attempted')
    endReloadInFlight()
    expect(chunkReload.handleChunkLoadError(message)).toBe('suppressed')
    // Global #1 finishes first (5ms), Tagged #2 ('suppressed') finishes second (25ms),
    // Tagged #1 ('attempted') finishes third (60ms), Global #2 finishes last (95ms).
    captureDelayedGlobal(message, 5)
    captureDelayedGlobal(message, 95)

    await sentry.flush(1000)

    const summary = sentEvents.map((ev) => ({
      level: ev.level,
      chunk_reload: (ev.tags as Record<string, string> | undefined)
        ?.chunk_reload
    }))
    expect(summary).toHaveLength(1)
    expect(summary).toContainEqual({
      level: 'error',
      chunk_reload: 'suppressed'
    })

    // Also verify concurrent same-reference plain-object rejections when global finishes first.
    sentEvents.length = 0
    sessionStorage.clear()
    globalCallIndex = 0
    const sharedObjectRejection = {
      name: 'ChunkLoadError',
      message: 'Failed to load chunk /_next/static/chunks/shared-object.js'
    }
    expect(chunkReload.handleChunkLoadError(sharedObjectRejection)).toBe(
      'attempted'
    )
    endReloadInFlight()
    expect(chunkReload.handleChunkLoadError(sharedObjectRejection)).toBe(
      'suppressed'
    )
    captureDelayedGlobal(sharedObjectRejection, ++globalCallIndex * 5)
    captureDelayedGlobal(sharedObjectRejection, ++globalCallIndex * 5)

    await sentry.flush(1000)

    const objSummary = sentEvents.map((ev) => ({
      level: ev.level,
      chunk_reload: (ev.tags as Record<string, string> | undefined)
        ?.chunk_reload
    }))
    expect(objSummary).toHaveLength(1)
    expect(objSummary).toContainEqual({
      level: 'error',
      chunk_reload: 'suppressed'
    })
  })

  it('resolves deferred global captures from the handler outcomes: silent reload, 1 suppressed error', async () => {
    const { chunkReload, sentry } = await loadClientModules()
    const repeatedMessage =
      'Failed to load chunk /_next/static/chunks/global-first-shared.js'

    const captureGlobalRejection = (reason: unknown) => {
      sentry.withScope((scope) => {
        scope.addEventProcessor((event) => {
          if (event.exception?.values?.[0]) {
            event.exception.values[0].mechanism = {
              type: 'auto.browser.global_handlers.onunhandledrejection',
              handled: false
            }
          }
          return event
        })
        sentry.captureException(reason)
      })
    }

    // global1, global2 (both deferred) -> handler1 attempted, handler2 suppressed
    captureGlobalRejection(repeatedMessage)
    captureGlobalRejection(repeatedMessage)
    expect(chunkReload.handleChunkLoadError(repeatedMessage)).toBe('attempted')
    endReloadInFlight()
    expect(chunkReload.handleChunkLoadError(repeatedMessage)).toBe('suppressed')

    await sentry.flush(1000)

    expect(reloadMock).toHaveBeenCalledTimes(1)
    const summary = sentEvents.map((ev) => ({
      level: ev.level,
      chunk_reload: (ev.tags as Record<string, string> | undefined)
        ?.chunk_reload
    }))
    expect(summary).toEqual([{ level: 'error', chunk_reload: 'suppressed' }])
  })

  it('reports the first chunk failure if the browser never unloads (e.g. cancelled beforeunload prompt), and stays silent when pagehide fires', async () => {
    vi.useFakeTimers()
    try {
      const { chunkReload, sentry } = await loadClientModules()

      // Case 1: Reload is cancelled (no pagehide fires) -> fallback reports 1 suppressed error.
      const cancelledError = new Error(
        'Failed to load chunk /_next/static/chunks/cancelled.js'
      )
      cancelledError.name = 'ChunkLoadError'
      expect(chunkReload.handleChunkLoadError(cancelledError)).toBe('attempted')
      expect(reloadMock).toHaveBeenCalledTimes(1)
      expect(sentEvents).toHaveLength(0)

      await vi.advanceTimersByTimeAsync(
        chunkReload.UNRECOVERED_RELOAD_FALLBACK_MS
      )
      vi.useRealTimers()
      await sentry.flush(1000)

      expect(sentEvents).toHaveLength(1)
      expect(sentEvents[0]?.level).toBe('error')
      expect(
        (sentEvents[0]?.tags as Record<string, string>)?.chunk_reload
      ).toBe('suppressed')

      // Case 2: Reload completes (pagehide fires before fallback delay) -> 0 events sent.
      vi.useFakeTimers()
      sentEvents.length = 0
      sessionStorage.clear()
      const recoveredError = new Error(
        'Failed to load chunk /_next/static/chunks/recovered.js'
      )
      recoveredError.name = 'ChunkLoadError'
      expect(chunkReload.handleChunkLoadError(recoveredError)).toBe('attempted')
      window.dispatchEvent(new Event('pagehide'))

      await vi.advanceTimersByTimeAsync(
        chunkReload.UNRECOVERED_RELOAD_FALLBACK_MS * 2
      )
      vi.useRealTimers()
      await sentry.flush(1000)

      expect(sentEvents).toHaveLength(0)
    } finally {
      vi.useRealTimers()
    }
  })

  it('preserves an unhandled error with a nested ChunkLoadError cause when the reload guard is never set', async () => {
    const { sentry } = await loadClientModules()
    const innerChunk = new Error(
      'Failed to load chunk /_next/static/chunks/nested.js'
    )
    innerChunk.name = 'ChunkLoadError'
    const middle = new Error('Middle wrapper', { cause: innerChunk })
    const outer = new Error('Outer unhandled failure', { cause: middle })

    sentry.withScope((scope) => {
      scope.addEventProcessor((event) => {
        if (event.exception?.values?.[0]) {
          event.exception.values[0].mechanism = {
            type: 'auto.browser.global_handlers.onerror',
            handled: false
          }
        }
        return event
      })
      sentry.captureException(outer)
    })

    await sentry.flush(1000)

    expect(reloadMock).not.toHaveBeenCalled()
    expect(sentEvents).toHaveLength(1)
    expect(sentEvents[0]?.level).toBe('error')
  })
})

import { describe, expect, it, vi } from 'vitest'

// The module calls Sentry init() at import time; keep the options it passes.
const { init } = vi.hoisted(() => ({ init: vi.fn() }))
vi.mock('@sentry/nextjs', () => ({
  addIntegration: vi.fn(),
  captureRouterTransitionStart: vi.fn(),
  init,
  lazyLoadIntegration: vi.fn(() => Promise.resolve(vi.fn()))
}))

import { isExtensionInpageEvent } from '@/instrumentation-client'

type Frame = { filename?: string; function?: string }
const value = (frames: Frame[] | undefined, type = 'Error') => ({
  type,
  value: 'Application error',
  ...(frames ? { stacktrace: { frames } } : {})
})

const INPAGE = 'app:///scripts/inpage.js'
const APP_CHUNK = 'https://app.example.test/_next/static/chunks/main-abc123.js'

describe('isExtensionInpageEvent', () => {
  it.each([
    INPAGE,
    'chrome-extension://abcdefghijklmnop/scripts/inpage.js',
    'moz-extension://0000-1111/inpage.js',
    'inpage.js'
  ])('matches a stack made only of %s', (filename) => {
    expect(
      isExtensionInpageEvent({
        exception: {
          values: [value([{ filename, function: 'Object.connect' }])]
        }
      })
    ).toBe(true)
  })

  it('matches when EVERY exception in a cause chain is inpage-only', () => {
    expect(
      isExtensionInpageEvent({
        exception: {
          values: [
            value([{ filename: INPAGE }]),
            value([{ filename: INPAGE }], 'i')
          ]
        }
      })
    ).toBe(true)
  })

  it('does NOT match when any frame is application code', () => {
    expect(
      isExtensionInpageEvent({
        exception: {
          values: [value([{ filename: APP_CHUNK }, { filename: INPAGE }])]
        }
      })
    ).toBe(false)
  })

  it('does NOT match when one exception in the chain is application code', () => {
    expect(
      isExtensionInpageEvent({
        exception: {
          values: [
            value([{ filename: INPAGE }]),
            value([{ filename: APP_CHUNK }])
          ]
        }
      })
    ).toBe(false)
  })

  it.each([
    'https://app.example.test/_next/static/chunks/inpage.js',
    'https://app.example.test/_next/static/chunks/inpage-abc123.js',
    'app:///scripts/not-inpage.js',
    'app:///scripts/inpage.js.map',
    'app:///inpage/page.js',
    ''
  ])('does NOT match the look-alike filename %s', (filename) => {
    expect(
      isExtensionInpageEvent({ exception: { values: [value([{ filename }])] } })
    ).toBe(false)
  })

  it('does NOT match without stack evidence', () => {
    expect(isExtensionInpageEvent({})).toBe(false)
    expect(isExtensionInpageEvent({ exception: {} })).toBe(false)
    expect(isExtensionInpageEvent({ exception: { values: [] } })).toBe(false)
    expect(
      isExtensionInpageEvent({ exception: { values: [value(undefined)] } })
    ).toBe(false)
    expect(isExtensionInpageEvent({ exception: { values: [value([])] } })).toBe(
      false
    )
    expect(
      isExtensionInpageEvent({
        exception: { values: [value([{ function: 'connect' }])] }
      })
    ).toBe(false)
    expect(
      isExtensionInpageEvent({
        exception: { values: [value([{ filename: INPAGE }]), value(undefined)] }
      })
    ).toBe(false)
  })
})

describe('client beforeSend', () => {
  type SentEvent = Record<string, unknown> | null
  // beforeSend answers synchronously except for a global-handler chunk capture
  // that no chunk handler has decided yet, which it settles one task later.
  const beforeSendMaybeDeferred = init.mock.calls[0]?.[0]?.beforeSend as (
    event: Record<string, unknown>,
    hint: { originalException?: unknown }
  ) => SentEvent | PromiseLike<SentEvent>
  const beforeSend = (
    event: Record<string, unknown>,
    hint: { originalException?: unknown }
  ): SentEvent => {
    const result = beforeSendMaybeDeferred(event, hint)
    if (result instanceof Promise) {
      throw new Error('expected a synchronous beforeSend result')
    }
    return result as SentEvent
  }

  const eventWith = (filename: string) => ({
    level: 'error',
    exception: {
      values: [
        {
          type: 'Error',
          value: 'Application error',
          stacktrace: { frames: [{ filename, function: 'Object.connect' }] }
        }
      ]
    }
  })

  it('is the filter the client registers at import', () => {
    expect(typeof beforeSendMaybeDeferred).toBe('function')
  })

  it('drops an event raised entirely inside an extension inpage script', () => {
    const error = new Error('Application error')
    expect(
      beforeSend(eventWith(INPAGE), { originalException: error })
    ).toBeNull()
  })

  it('keeps the same error when it comes from application code', () => {
    const error = new Error('Application error')
    const sent = beforeSend(eventWith(APP_CHUNK), { originalException: error })
    expect(sent).not.toBeNull()
    expect(sent?.level).toBe('error')
    expect(
      (sent?.exception as { values: Array<{ value: string }> }).values[0].value
    ).toBe('Application error')
  })

  it('keeps an application error that merely passes through an inpage frame', () => {
    const event = eventWith(INPAGE)
    event.exception.values[0].stacktrace.frames.unshift({
      filename: APP_CHUNK,
      function: 'onClick'
    })
    expect(
      beforeSend(event, { originalException: new Error('Application error') })
    ).not.toBeNull()
  })

  it('drops auto-recovered attempted ChunkLoadError events while keeping suppressed reloads as error', async () => {
    sessionStorage.clear()
    const chunkError = new Error(
      'Failed to load chunk /_next/static/chunks/main.js'
    )
    chunkError.name = 'ChunkLoadError'

    const unhandledGlobalEvent = {
      level: 'error',
      exception: {
        values: [
          {
            type: 'ChunkLoadError',
            value: 'Application error',
            mechanism: {
              type: 'auto.browser.global_handlers.onunhandledrejection',
              handled: false
            },
            stacktrace: {
              frames: [
                {
                  filename: '[turbopack]/browser/runtime/base/runtime-base.ts',
                  function: 'entry'
                }
              ]
            }
          }
        ]
      }
    }
    // No chunk handler decides this occurrence, so the deferred global capture
    // is preserved once the handler's turn has passed.
    const deferredGlobal = beforeSendMaybeDeferred(
      structuredClone(unhandledGlobalEvent),
      { originalException: chunkError }
    )
    expect(deferredGlobal).toBeInstanceOf(Promise)
    const preservedGlobalUnreloaded = await deferredGlobal
    expect(preservedGlobalUnreloaded).not.toBeNull()
    expect(preservedGlobalUnreloaded?.level).toBe('error')

    const attemptedEvent = {
      level: 'error',
      tags: { chunk_reload: 'attempted' },
      exception: {
        values: [
          {
            type: 'ChunkLoadError',
            value: 'Application error',
            mechanism: { type: 'generic', handled: true }
          }
        ]
      }
    }
    const droppedAttempted = beforeSend(attemptedEvent, {
      originalException: chunkError
    })
    expect(droppedAttempted).toBeNull()

    const suppressedEvent = {
      level: 'error',
      tags: { chunk_reload: 'suppressed' },
      exception: {
        values: [
          {
            type: 'ChunkLoadError',
            value: 'Application error',
            mechanism: { type: 'generic', handled: true }
          }
        ]
      }
    }
    const sentSuppressed = beforeSend(suppressedEvent, {
      originalException: chunkError
    })
    expect(sentSuppressed).not.toBeNull()
    expect(sentSuppressed?.level).toBe('error')
    expect((sentSuppressed?.tags as Record<string, string>)?.chunk_reload).toBe(
      'suppressed'
    )
  })

  it('drops browser native fetch network-rejection TypeErrors while retaining ordinary runtime TypeErrors', () => {
    const nonAbortParentheticals = [
      'Failed to fetch (net::ERR_NAME_NOT_RESOLVED)',
      'Load failed (network error)',
      'cancelled (request superseded)',
      'Network request failed (timeout)'
    ]
    // These must reach the parenthetical matcher, not the earlier abort check.
    for (const message of nonAbortParentheticals) {
      expect(message.toLowerCase()).not.toContain('abort')
    }
    for (const message of [
      'Failed to fetch',
      'Failed to fetch (net::ERR_ABORTED)',
      ...nonAbortParentheticals,
      'Load failed',
      'NetworkError when attempting to fetch resource.',
      'cancelled',
      'canceled',
      'Network request failed'
    ]) {
      const fetchError = new TypeError(message)
      const fetchEvent = {
        level: 'error',
        tags: {
          component: 'ErrorBoundary',
          operation: 'browser.render.home',
          error_code: 'REACT_RENDER_FAILURE',
          source: 'react.error-boundary'
        },
        exception: {
          values: [
            {
              type: 'TypeError',
              value: 'Application error',
              mechanism: { type: 'generic', handled: true },
              stacktrace: null
            }
          ]
        }
      }
      expect(
        beforeSend(fetchEvent, { originalException: fetchError }),
        `should drop browser fetch TypeError: ${message}`
      ).toBeNull()
    }

    // Runtime TypeErrors, including near misses that start or end like a
    // browser fetch failure, must still be reported.
    for (const message of [
      "Cannot read properties of undefined (reading 'id')",
      'Failed to fetch user profile: bad shape',
      'Failed to fetch (x) trailing',
      'Load failed to render widget',
      'cancelled the order twice',
      'Network request failed for an unknown reason',
      'Unexpected: Failed to fetch'
    ]) {
      const runtimeTypeError = new TypeError(message)
      const runtimeEvent = {
        level: 'error',
        tags: {
          component: 'ErrorBoundary',
          operation: 'browser.render.home',
          error_code: 'REACT_RENDER_FAILURE',
          source: 'react.error-boundary'
        },
        exception: {
          values: [
            {
              type: 'TypeError',
              value: 'Application error',
              mechanism: { type: 'generic', handled: true }
            }
          ]
        }
      }
      expect(
        beforeSend(runtimeEvent, { originalException: runtimeTypeError }),
        `should keep runtime TypeError: ${message}`
      ).not.toBeNull()
    }
  })
})

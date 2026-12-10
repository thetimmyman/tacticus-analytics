import { captureRouterTransitionStart, init } from '@sentry/nextjs'
import { sanitizeSentryEvent } from './app/lib/monitoring/sentry-privacy'
import { hasTransientCause } from './app/lib/monitoring/transient-error'
import {
  initChunkReloadListeners,
  isChunkLoadError,
  resolveChunkTelemetryEvent,
  isChunkReloadInFlight,
  settleDeferredGlobalChunkEvent,
  UNRECOGNIZED_SUPPRESSED
} from './app/lib/client/chunk-reload'
import { unwrapCapturedOriginalException } from './app/lib/monitoring/sentry'

const dsn =
  process.env.NEXT_PUBLIC_SENTRY_DSN || process.env.NEXT_PUBLIC_GLITCHTIP_DSN

const parseSampleRate = (raw: string | undefined, fallback: number) => {
  const parsed = Number(raw ?? fallback)
  return Number.isFinite(parsed) && parsed >= 0 && parsed <= 1
    ? parsed
    : fallback
}

const tracesSampleRate = parseSampleRate(
  process.env.NEXT_PUBLIC_SENTRY_TRACES_SAMPLE_RATE ??
    process.env.SENTRY_TRACES_SAMPLE_RATE,
  0.1
)
// auth-js processLock acquire timeout. The SDK swallows its own background
// refresh timeouts, so one reaching Sentry is a real stalled user-facing call.
export const isProcessLockTimeout = (name: string, message: string): boolean =>
  /processlockacquiretimeout/i.test(name) ||
  (/acquiring .*lock/i.test(message) && /timed out/i.test(message))

/** True only when the whole exception chain is the lock timeout; a wrapping real error keeps its severity. */
export function isProcessLockTimeoutEvent(event: {
  exception?: { values?: Array<{ type?: string; value?: string }> }
}): boolean {
  const values = event.exception?.values
  if (!values || values.length === 0) return false
  return values.every((v) => isProcessLockTimeout(v.type ?? '', v.value ?? ''))
}

// A browser extension's injected page script is always named inpage.js; the app ships no such file.
const isExtensionInpageFrame = (filename: string | undefined): boolean =>
  typeof filename === 'string' &&
  !filename.includes('/_next/') &&
  /(?:^|\/)inpage\.js(?:[?#].*)?$/.test(filename)

/** True only when every frame of every exception in the chain is an extension inpage script. */
export function isExtensionInpageEvent(event: {
  exception?: {
    values?: Array<{ stacktrace?: { frames?: Array<{ filename?: string }> } }>
  }
}): boolean {
  const values = event.exception?.values
  if (!values || values.length === 0) return false
  return values.every((v) => {
    const frames = v.stacktrace?.frames
    return (
      Array.isArray(frames) &&
      frames.length > 0 &&
      frames.every((f) => isExtensionInpageFrame(f.filename))
    )
  })
}

const BROWSER_NETWORK_FETCH_ERROR_MESSAGE_PATTERN =
  /^(?:Failed to fetch(?:\s*\([^)]*\))?\.?|Load failed(?:\s*\([^)]*\))?\.?|NetworkError when attempting to fetch resource\.?|cancell?ed(?:\s*\([^)]*\))?\.?|Network request failed(?:\s*\([^)]*\))?\.?)$/iu

function isChunkLoadErrorEvent(
  event: {
    exception?: {
      values?: Array<{
        type?: string
        value?: string
      }>
    }
  },
  error: unknown
): boolean {
  if (isChunkLoadError(error)) {
    return true
  }
  const values = event.exception?.values
  if (!values || values.length === 0) {
    return false
  }
  return values.some((v) => v.type === 'ChunkLoadError')
}

function isBrowserNetworkFetchTypeError(error: Error): boolean {
  if (error.name !== 'TypeError' || isChunkLoadError(error)) {
    return false
  }
  return BROWSER_NETWORK_FETCH_ERROR_MESSAGE_PATTERN.test(error.message.trim())
}

const CONTINUE_FILTERING = Symbol('continue-filtering')

/** Apply a resolved chunk_reload outcome; CONTINUE_FILTERING leaves the event to the generic filters. */
function applyChunkResolution<T extends { tags?: { [key: string]: unknown } }>(
  event: T,
  resolution: string | undefined
): T | null | typeof CONTINUE_FILTERING {
  if (resolution === 'duplicate') {
    return null
  }

  if (resolution === 'unreloaded') {
    // A global handler saw a chunk failure that no handler reloaded (for
    // example, a nested chunk cause that handleChunkLoadError ignores).
    // Preserve it instead of dropping an unrecovered failure.
    return sanitizeSentryEvent(event)
  }

  if (resolution === UNRECOGNIZED_SUPPRESSED) {
    // No chunk handler decided this capture (for example a separate nested
    // chunk failure), so an in-flight reload's fallback does not cover it.
    event.tags = { ...event.tags, chunk_reload: 'suppressed' }
    return sanitizeSentryEvent(event)
  }

  if (resolution !== undefined) {
    event.tags = { ...event.tags, chunk_reload: resolution }
  }

  if (resolution === 'attempted') {
    // Auto-recovered stale-tab reloads are routine deploy churn; Sentry's built-in
    // ChunkLoadError fingerprint overrides client fingerprints, so drop them here
    // and only report suppressed failures where recovery could not run.
    return null
  }

  if (resolution === 'suppressed') {
    // A further chunk failure the reload handler recognized while this page's
    // reload is still in flight is covered by that reload's own fallback
    // report; the fallback clears the in-flight state before it captures, so
    // its report is still sent.
    return isChunkReloadInFlight() ? null : sanitizeSentryEvent(event)
  }

  return CONTINUE_FILTERING
}

// Register chunk listeners before init() so tagged captures run ahead of Sentry global handlers.
initChunkReloadListeners()

const sentryEnabled =
  process.env.NEXT_PUBLIC_RUNTIME_PROFILE !== 'desktop' &&
  Boolean(dsn) &&
  (process.env.SENTRY_ENVIRONMENT || process.env.NODE_ENV) === 'production'
init({
  dsn,
  enabled: sentryEnabled,
  // Local tunnel so the server fans envelopes out to Sentry and GlitchTip.
  tunnel: '/monitoring',
  environment: process.env.SENTRY_ENVIRONMENT || process.env.NODE_ENV,
  release: process.env.NEXT_PUBLIC_BUILD_SHA,
  tracesSampleRate,
  // Session Replay is deliberately excluded.
  replaysSessionSampleRate: 0,
  replaysOnErrorSampleRate: 0,

  // Keep automatic user and request data out of browser telemetry.
  dataCollection: {
    userInfo: false,
    cookies: false,
    httpHeaders: false,
    httpBodies: [],
    urlQueryParams: false
  },

  beforeSend(event, hint) {
    const error = hint.originalException

    // AbortErrors are expected; check metadata first (a DOMException may fail instanceof Error).
    const exceptionType = event.exception?.values?.[0]?.type
    const exceptionValue = event.exception?.values?.[0]?.value || ''
    if (
      exceptionType === 'AbortError' ||
      exceptionValue.toLowerCase().includes('aborted') ||
      exceptionValue.includes('signal is aborted')
    ) {
      return null
    }

    // An error raised entirely inside an extension's injected script is not ours.
    if (isExtensionInpageEvent(event)) {
      return null
    }

    // Keep lock timeouts as one fingerprinted warning issue, not an error.
    if (isProcessLockTimeoutEvent(event)) {
      event.level = 'warning'
      event.fingerprint = ['supabase-auth-processlock-timeout']
      return sanitizeSentryEvent(event)
    }

    // Classify chunk reload telemetry without dropping the sole SDK capture when
    // Sentry global handlers catch an error before handleChunkLoadError runs.
    const existingChunkReloadTag = (
      event.tags as Record<string, unknown> | undefined
    )?.chunk_reload
    const isChunkEvent = isChunkLoadErrorEvent(event, error)
    const isGlobalHandler =
      event.exception?.values?.some(
        ({ mechanism }) =>
          mechanism?.type ===
            'auto.browser.global_handlers.onunhandledrejection' ||
          mechanism?.type === 'auto.browser.global_handlers.onerror'
      ) ?? false

    if (isChunkEvent || typeof existingChunkReloadTag === 'string') {
      const chunkErrorKey = unwrapCapturedOriginalException(error)
      const chunkResolution = resolveChunkTelemetryEvent(chunkErrorKey, {
        existingTag:
          typeof existingChunkReloadTag === 'string'
            ? existingChunkReloadTag
            : undefined,
        isGlobalHandler
      })

      if (chunkResolution === 'deferred') {
        // A global handler ran before the chunk listeners decided this failure.
        // They run later in the same event dispatch, so one task is enough to
        // learn whether the page is reloading (drop) or not (report once).
        return new Promise((resolve) => {
          setTimeout(() => {
            const settled = applyChunkResolution(
              event,
              settleDeferredGlobalChunkEvent(chunkErrorKey)
            )
            resolve(
              settled === CONTINUE_FILTERING
                ? sanitizeSentryEvent(event)
                : settled
            )
          }, 0)
        })
      }

      const applied = applyChunkResolution(
        event,
        chunkResolution ??
          (typeof existingChunkReloadTag === 'string'
            ? existingChunkReloadTag
            : undefined)
      )
      if (applied !== CONTINUE_FILTERING) {
        return applied
      }
    }

    if (error instanceof Error) {
      if (
        error.name === 'AbortError' ||
        error.message.toLowerCase().includes('aborted') ||
        error.message.includes('The operation was aborted') ||
        error.message.includes('signal is aborted')
      ) {
        return null
      }

      if (
        /invalid signature|permission denied|access denied|unauthorized|forbidden/i.test(
          error.message
        )
      ) {
        return sanitizeSentryEvent(event)
      }

      // Schema cache errors are temporary and resolve on retry.
      if (
        error.message.includes('schema cache') ||
        (error.message.includes('does not exist') &&
          error.message.includes('function'))
      ) {
        return null
      }

      if (
        error.message.includes('fetch failed') ||
        error.message.includes('failed to pipe response') ||
        error.message.includes('ECONNRESET') ||
        error.message.includes('ETIMEDOUT') ||
        error.message.includes('socket hang up') ||
        isBrowserNetworkFetchTypeError(error)
      ) {
        return null
      }

      // A transient failure behind a fail-closed wrapper is the same event.
      if (hasTransientCause(error)) {
        return null
      }

      // Boss/team validation errors are user input errors.
      if (
        error.message.includes('Invalid boss') ||
        error.message.includes('Invalid team') ||
        error.message.includes('VALIDATION')
      ) {
        return null
      }
    }

    return sanitizeSentryEvent(event)
  }
})

export const onRouterTransitionStart = captureRouterTransitionStart

import { createComponentLogger } from '@/app/lib/logging'
import { withRetry, TACTICUS_API_POLICY } from '@/app/lib/resilience'
import type { WithRetryOptions } from '@/app/lib/resilience'
import { API_URLS, API_REQUEST_CONFIG } from '@tacticus/app-core/api-constants'
import {
  cancelResponseBody,
  withResponseBodyTimeout
} from '@/app/lib/utils/async-timeout'
import {
  providerFetch,
  withProviderRetry
} from '@/app/lib/network/provider-metrics'
import { refuseDuringReset } from '@/app/lib/network/reset-window'

export const logger = createComponentLogger('lib.sync.api-operations')

export const CONFIG = {
  api: {
    baseUrl: API_URLS.TACTICUS.BASE,
    lokiUrl: API_URLS.TACTICUS.LOKI,
    requestTimeout: API_REQUEST_CONFIG.TIMEOUTS.SHORT,
    lokiTimeout: 15000
  }
} as const

export function getErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

/**
 * By default the headers and the body each get `timeoutMs`, so a request can take
 * twice that. With `limitCoversBody` the whole request gets it once, and is
 * refused when that could run into the daily reset window.
 */
export async function fetchWithAbortTimeout(
  url: string,
  options: RequestInit,
  timeoutMs: number,
  responseLabel: string,
  behavior: {
    convertAbortToTimeoutError?: boolean
    limitCoversBody?: boolean
  } = {}
): Promise<Response> {
  if (behavior.limitCoversBody) refuseDuringReset(timeoutMs)
  const startedAt = performance.now()
  const controller = new AbortController()
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs)
  let bodyLimitMs = timeoutMs

  try {
    const response = await providerFetch(url, {
      ...options,
      signal: options.signal
        ? AbortSignal.any([options.signal, controller.signal])
        : controller.signal
    })
    if (behavior.limitCoversBody) {
      // The timer keeps running, so it also ends a body that nobody reads.
      bodyLimitMs = Math.max(0, timeoutMs - (performance.now() - startedAt))
      timeoutId.unref?.()
    } else {
      clearTimeout(timeoutId)
    }
    return withResponseBodyTimeout(response, bodyLimitMs, responseLabel, {
      onTimeout: () => controller.abort()
    })
  } catch (error) {
    clearTimeout(timeoutId)
    if (
      behavior.convertAbortToTimeoutError &&
      error instanceof Error &&
      error.name === 'AbortError'
    ) {
      throw new Error(`Request timed out after ${timeoutMs}ms`)
    }
    throw error
  }
}

export async function fetchWithCircuitBreaker(
  url: string,
  options: RequestInit,
  maxRetries = 3,
  timeoutMs: number = CONFIG.api.requestTimeout,
  isRetry = false
): Promise<Response> {
  const policy: WithRetryOptions = {
    ...TACTICUS_API_POLICY,
    maxAttempts: maxRetries + 1
  }
  let requestAttempt = 0
  return withRetry(
    () =>
      withProviderRetry(requestAttempt++ > 0 || isRetry, async () => {
        const response = await fetchWithAbortTimeout(
          url,
          options,
          timeoutMs,
          'sync API response',
          { convertAbortToTimeoutError: true }
        )
        if (!response.ok && response.status >= 500) {
          cancelResponseBody(response)
          throw new Error(`HTTP ${response.status}: ${response.statusText}`)
        }
        return response
      }),
    policy
  )
}

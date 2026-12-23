import { corsHeaders } from './cors-headers.ts'
import {
  type ProviderAdmissionError,
  providerHoldSeconds,
  ProviderResetWindowError
} from './provider-admission.ts'

export interface JsonResponseOptions {
  status?: number
  headers?: Record<string, string>
}

export function jsonResponse(
  data: unknown,
  options: JsonResponseOptions = {}
): Response {
  const { status = 200, headers = {} } = options
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      ...corsHeaders,
      'Content-Type': 'application/json',
      ...headers
    }
  })
}

export function successResponse(
  data: unknown,
  options: JsonResponseOptions = {}
): Response {
  return jsonResponse(data, { status: 200, ...options })
}

export function errorResponse(
  message: string,
  status = 500,
  details?: unknown
): Response {
  const body: Record<string, unknown> = {
    success: false,
    error: status >= 500 ? 'Internal server error' : message
  }
  if (details !== undefined && status < 500) {
    body.details = details
  }
  return jsonResponse(body, { status })
}

/** The provider is limiting requests: callers must wait, not resend. */
export function providerHoldResponse(
  retryAfterSeconds: number | undefined,
  details: Record<string, unknown> = {}
): Response {
  const seconds = providerHoldSeconds(retryAfterSeconds)
  return jsonResponse(
    {
      success: false,
      // No number here: retry rules match on digits in error text.
      error: 'Tacticus is limiting requests right now. Try again later.',
      retry_after_seconds: seconds,
      ...details
    },
    { status: 503, headers: { 'Retry-After': String(seconds) } }
  )
}

/**
 * We held the request back ourselves. `reset_pause_until` marks the daily reset
 * pause, so callers do not count it as a failure of the guild or the provider.
 */
export function providerRefusalResponse(
  refusal: ProviderAdmissionError,
  details: Record<string, unknown> = {}
): Response {
  return providerHoldResponse(refusal.retryAfterSeconds, {
    ...details,
    ...(refusal instanceof ProviderResetWindowError && {
      error: refusal.message,
      reset_pause_until: refusal.reopensAt.toISOString()
    })
  })
}

export function badRequestResponse(
  message: string,
  details?: unknown
): Response {
  return errorResponse(message, 400, details)
}

export function notFoundResponse(message: string, details?: unknown): Response {
  return errorResponse(message, 404, details)
}

export function unauthorizedResponse(message = 'Unauthorized'): Response {
  return errorResponse(message, 401)
}

export function corsOptionsResponse(): Response {
  return new Response('ok', { headers: corsHeaders })
}

import {
  ProviderResetWindowError,
  refuseDuringResetWindow
} from '@/supabase/functions/_shared/provider-admission'
import { providerResetPause } from '@/supabase/functions/_shared/provider-reset-window'

/**
 * Throws `ProviderResetWindowError` when a provider request may not start now.
 * Senders outside `providerFetch` call this right before each send. Pass the
 * request's time limit only if it covers the response body as well.
 */
export function refuseDuringReset(endsWithinMs?: number): void {
  refuseDuringResetWindow(process.env.PROVIDER_RESET_WINDOW_UTC, endsWithinMs)
}

/**
 * The signal for a request that must end within `limitMs`, body included.
 * Refuses instead when that limit could run into the daily reset window.
 */
export function limitBeforeReset(limitMs: number): AbortSignal {
  refuseDuringReset(limitMs)
  return AbortSignal.timeout(limitMs)
}

/**
 * For work that repeats within minutes: skip this run, because queueing every
 * skipped run would send them all when the pause ends.
 */
export function pausedForReset(): boolean {
  return (
    providerResetPause({
      now: Date.now(),
      setting: process.env.PROVIDER_RESET_WINDOW_UTC
    }) !== null
  )
}

/**
 * The same refusal when an edge function was the one to hold a request back, or
 * undefined for any other answer. Takes the answer parsed or as text. Throwing
 * it defers a job with its attempt returned, or tells a person when to come back.
 */
export function edgeResetRefusal(
  answer: unknown
): ProviderResetWindowError | undefined {
  let body = answer
  if (typeof answer === 'string') {
    try {
      body = JSON.parse(answer)
    } catch {
      return undefined
    }
  }
  if (!body || typeof body !== 'object') return undefined
  const { reset_pause_until: until, retry_after_seconds: wait } = body as {
    reset_pause_until?: unknown
    retry_after_seconds?: unknown
  }
  if (typeof until !== 'string' || Number.isNaN(Date.parse(until)))
    return undefined
  return new ProviderResetWindowError(
    new Date(until),
    typeof wait === 'number' ? wait : undefined
  )
}

/** For a catch that would otherwise blame the key, the guild or the provider. */
export function rethrowIfResetWindow(error: unknown): void {
  if (error instanceof ProviderResetWindowError) throw error
}

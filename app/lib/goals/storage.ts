import type { Goal } from './model'
import { salvageGoals } from './validate'

export const STORAGE_VERSION = 1
const KEY_PREFIX = 'tacticus-analytics:goals:v1:'

/** The slice of `Storage` this module needs, so tests can pass a fake. */
export type GoalStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>

/** Namespaced per signed-in user so two accounts in one browser never mix. */
export function goalsStorageKey(userId: string): string {
  return `${KEY_PREFIX}${encodeURIComponent(userId)}`
}

/** `window.localStorage`, or null where the browser blocks it. */
export function getBrowserStorage(): GoalStorage | null {
  try {
    if (typeof window === 'undefined') return null
    const storage = window.localStorage
    // Some browsers hand back an object that throws on first use.
    storage.getItem(goalsStorageKey('probe'))
    return storage
  } catch {
    return null
  }
}

export type LoadStatus =
  /** Nothing saved yet. */
  | 'empty'
  | 'ok'
  /** Some saved goals were unreadable and left out. */
  | 'partial'
  /** The saved data could not be read at all; it was set aside. */
  | 'corrupt'
  /** Storage is blocked or unavailable. */
  | 'unavailable'

export interface LoadResult {
  goals: Goal[]
  status: LoadStatus
  dropped: number
}

export function loadGoals(
  storage: GoalStorage | null,
  userId: string
): LoadResult {
  if (storage === null || userId === '') {
    return { goals: [], status: 'unavailable', dropped: 0 }
  }
  const key = goalsStorageKey(userId)
  let raw: string | null
  try {
    raw = storage.getItem(key)
  } catch {
    return { goals: [], status: 'unavailable', dropped: 0 }
  }
  if (raw === null) return { goals: [], status: 'empty', dropped: 0 }

  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch {
    parsed = undefined
  }
  const envelope = parsed as { version?: unknown; goals?: unknown } | undefined
  if (
    typeof envelope !== 'object' ||
    envelope === null ||
    envelope.version !== STORAGE_VERSION ||
    !Array.isArray(envelope.goals)
  ) {
    // Keep what was there under another key so a later save cannot destroy it.
    try {
      storage.setItem(`${key}:unreadable`, raw)
    } catch {
      // Nothing more can be done; the player is told either way.
    }
    return { goals: [], status: 'corrupt', dropped: 0 }
  }
  const { goals, dropped } = salvageGoals(envelope.goals)
  return { goals, status: dropped > 0 ? 'partial' : 'ok', dropped }
}

export type SaveResult =
  { ok: true } | { ok: false; reason: 'unavailable' | 'full' }

export function saveGoals(
  storage: GoalStorage | null,
  userId: string,
  goals: readonly Goal[]
): SaveResult {
  if (storage === null || userId === '') {
    return { ok: false, reason: 'unavailable' }
  }
  try {
    storage.setItem(
      goalsStorageKey(userId),
      JSON.stringify({ version: STORAGE_VERSION, goals })
    )
    return { ok: true }
  } catch (error) {
    const name = error instanceof Error ? error.name : ''
    const full =
      name === 'QuotaExceededError' || name === 'NS_ERROR_DOM_QUOTA_REACHED'
    return { ok: false, reason: full ? 'full' : 'unavailable' }
  }
}

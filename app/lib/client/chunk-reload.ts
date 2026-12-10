/**
 * A tab open across a deploy 404s on the previous build's chunks; reload at most
 * once per session per build, so a broken deploy cannot loop.
 */

import { captureSentryException } from '@/app/lib/monitoring/sentry'

const SESSION_KEY_PREFIX = 'tacticus_chunk_reload_'

const CHUNK_LOAD_ERROR_NAME = 'ChunkLoadError'

const CHUNK_LOAD_ERROR_MESSAGE_PATTERNS: RegExp[] = [
  /Loading chunk [\w-]+ failed/i,
  /Failed to load chunk\b/i,
  /Failed to fetch dynamically imported module/i,
  /Importing a module script failed/i,
  /error loading dynamically imported module/i
]

// Parse failures from stale/corrupted chunks served as HTML after a deploy.
// Conservative patterns to avoid false positives from extension-injected scripts.
const CHUNK_PARSE_ERROR_MESSAGE_PATTERNS: RegExp[] = [
  /^Unexpected token/u,
  /^Unexpected end of input/u,
  /^Invalid or unexpected token/u,
  /^Unexpected reserved word/u,
  /^Unexpected number/u,
  /^Unexpected string/u,
  /^Unexpected identifier/u
]

const RUNTIME_JSON_PARSE_MESSAGE_PATTERN =
  /is not valid JSON|\bin JSON\b|^JSON\.parse:|^JSON Parse error:|JSON input/iu

const EXTENSION_FRAME_PATTERN =
  /(?:chrome|moz|safari(?:-web)?)-extension:|app:\/\/\/|(?:^|\/)inpage\.js\b/iu

export interface ChunkErrorContext {
  resourceFilename?: string
}

export type ChunkReloadOutcome = 'attempted' | 'suppressed' | 'ignored'

interface ErrorLike {
  name?: string
  message?: string
}

function readStringProperty(
  record: Record<string, unknown>,
  key: 'name' | 'message'
): string | undefined {
  try {
    const value = record[key]
    return typeof value === 'string' ? value : undefined
  } catch {
    return undefined
  }
}

function toErrorLike(value: unknown): ErrorLike | null {
  if (typeof value === 'string') {
    return { message: value }
  }
  if (value && typeof value === 'object') {
    const record = value as Record<string, unknown>
    const name = readStringProperty(record, 'name')
    const message = readStringProperty(record, 'message')
    if (name === undefined && message === undefined) {
      return null
    }
    return { name, message }
  }
  return null
}

function stripLocationLineCol(raw: string): {
  resource: string
  suffixCount: number
} {
  let resource = raw
  let suffixCount = 0

  while (suffixCount < 3) {
    const colonIndex = resource.lastIndexOf(':')
    if (colonIndex <= 0) break
    const tail = resource.slice(colonIndex + 1)
    if (!/^\d+$/u.test(tail)) break
    resource = resource.slice(0, colonIndex)
    suffixCount += 1
  }

  return { resource, suffixCount }
}

function isNextScriptResourceLocation(
  raw: string,
  options: { requireLineSuffix: boolean; allowNodeNextRuntime: boolean }
): boolean {
  const trimmed = raw.trim()
  if (
    trimmed.length === 0 ||
    /[\s()<>@]/u.test(trimmed) ||
    EXTENSION_FRAME_PATTERN.test(trimmed)
  ) {
    return false
  }

  const { resource, suffixCount } = stripLocationLineCol(trimmed)
  if (options.requireLineSuffix) {
    if (suffixCount === 0 || suffixCount > 2) return false
  } else if (suffixCount !== 0) {
    return false
  }

  const withoutQuery = resource.split('#')[0]?.split('?')[0] ?? ''
  if (!/\.m?js$/iu.test(withoutQuery)) {
    return false
  }

  if (
    withoutQuery.startsWith('http://') ||
    withoutQuery.startsWith('https://')
  ) {
    try {
      return new URL(withoutQuery).pathname.startsWith('/_next/static/')
    } catch {
      return false
    }
  }

  if (
    withoutQuery.startsWith('/_next/static/') ||
    withoutQuery.startsWith('_next/static/')
  ) {
    return true
  }

  if (!options.allowNodeNextRuntime) {
    return false
  }

  const normalized = withoutQuery.replaceAll('\\', '/')
  return (
    normalized.startsWith('node_modules/next/') ||
    normalized.includes('/node_modules/next/')
  )
}

function extractAnonymousFrameLocation(frameLine: string): string | null {
  if (frameLine.startsWith('at ')) {
    const target = frameLine
      .slice(3)
      .trim()
      .replace(/^async\s+/u, '')
    if (target.includes('(') || target.includes(')') || target.includes(' ')) {
      return null
    }
    return target
  }

  for (const prefix of ['@', 'global code@', 'module code@'] as const) {
    if (frameLine.startsWith(prefix)) {
      return frameLine.slice(prefix.length)
    }
  }

  return null
}

// Require top-level script-resource parse evidence so runtime JSON.parse/eval
// SyntaxErrors thrown from inside already-loaded Next chunks never trigger reload.
function hasChunkScriptParseEvidence(
  value: unknown,
  resourceFilename?: string
): boolean {
  if (!(value instanceof Error) || typeof value.stack !== 'string') {
    return false
  }

  const rawLines = value.stack.split(/\r?\n/u)
  const headerIndex = rawLines.findIndex((line) =>
    line.trimStart().startsWith('SyntaxError')
  )
  const preludeLines =
    headerIndex > 0
      ? rawLines
          .slice(0, headerIndex)
          .map((line) => line.trim())
          .filter(Boolean)
      : []
  const frameLines = (
    headerIndex >= 0 ? rawLines.slice(headerIndex + 1) : rawLines
  )
    .map((line) => line.trim())
    .filter(Boolean)

  if (frameLines.some((line) => EXTENSION_FRAME_PATTERN.test(line))) {
    return false
  }

  const preludeLine = preludeLines[0]
  if (preludeLine !== undefined) {
    const firstFrame = frameLines[0] ?? ''
    return (
      isNextScriptResourceLocation(preludeLine, {
        requireLineSuffix: true,
        allowNodeNextRuntime: true
      }) &&
      (firstFrame.startsWith('at new Script (') ||
        firstFrame.startsWith('at compileFunction (')) &&
      !frameLines.some((line) => line.includes('_next/'))
    )
  }

  const singleFrame = frameLines[0]
  if (frameLines.length === 1 && singleFrame !== undefined) {
    const location = extractAnonymousFrameLocation(singleFrame)
    return (
      location !== null &&
      isNextScriptResourceLocation(location, {
        requireLineSuffix: true,
        allowNodeNextRuntime: true
      })
    )
  }

  if (frameLines.length === 0 && typeof resourceFilename === 'string') {
    return isNextScriptResourceLocation(resourceFilename, {
      requireLineSuffix: false,
      allowNodeNextRuntime: false
    })
  }

  return false
}

function matchesSingleChunkLoadError(
  value: unknown,
  context?: ChunkErrorContext
): boolean {
  const errorLike = toErrorLike(value)
  if (!errorLike) return false
  if (errorLike.name === CHUNK_LOAD_ERROR_NAME) return true
  const message = errorLike.message ?? ''
  if (
    CHUNK_LOAD_ERROR_MESSAGE_PATTERNS.some((pattern) => pattern.test(message))
  ) {
    return true
  }
  return (
    errorLike.name === 'SyntaxError' &&
    !RUNTIME_JSON_PARSE_MESSAGE_PATTERN.test(message) &&
    CHUNK_PARSE_ERROR_MESSAGE_PATTERNS.some((pattern) =>
      pattern.test(message)
    ) &&
    hasChunkScriptParseEvidence(value, context?.resourceFilename)
  )
}

export function isChunkLoadError(
  value: unknown,
  context?: ChunkErrorContext
): boolean {
  try {
    if (matchesSingleChunkLoadError(value, context)) {
      return true
    }
    if (value instanceof Error && value.cause !== undefined) {
      return matchesSingleChunkLoadError(value.cause, context)
    }
  } catch {
    return false
  }
  return false
}

/** Without NEXT_PUBLIC_BUILD_SHA the guard cannot tell builds apart. */
export function resolveBuildId(): string {
  return process.env.NEXT_PUBLIC_BUILD_SHA || 'unknown-build'
}

function sessionKey(buildId: string): string {
  return `${SESSION_KEY_PREFIX}${buildId}`
}

function getSessionStorage(): Storage | null {
  try {
    if (typeof window === 'undefined' || !window.sessionStorage) {
      return null
    }
    return window.sessionStorage
  } catch {
    // Privacy mode can make sessionStorage throw on access.
    return null
  }
}

/** Report delay when the browser gave no sign that the reload navigation started. */
export const UNRECOVERED_RELOAD_FALLBACK_MS = 1500

/**
 * Report delay once the Navigation API confirmed the reload navigation started.
 * The old document stays active until the new response arrives, so a slow but
 * successful reload must not be reported as unrecovered after the short delay.
 */
export const STARTED_RELOAD_FALLBACK_MS = 30_000

const RECAPTURE_SUFFIX = ' (reload unrecovered)'

// Sentry's linked-errors integration reads at most five causes by default.
const MAX_RECAPTURE_CAUSE_DEPTH = 6

let cancelPendingReloadFallback: (() => void) | null = null

function cloneErrorChainForRecapture(error: Error, depth: number): Error {
  const cause = error.cause
  const clonedCause =
    cause instanceof Error && depth < MAX_RECAPTURE_CAUSE_DEPTH
      ? cloneErrorChainForRecapture(cause, depth + 1)
      : cause
  const cloned = new Error(
    `${error.message}${RECAPTURE_SUFFIX}`,
    cause !== undefined ? { cause: clonedCause } : undefined
  )
  cloned.name = error.name
  if (typeof error.stack === 'string') {
    cloned.stack = error.stack
  }
  return cloned
}

function cloneChunkErrorForRecapture(value: unknown): unknown {
  // Sentry's Dedupe integration (which runs before beforeSend) compares the
  // first exception of the event, and the SDK lists the innermost cause first.
  // Suffix every Error in the cause chain so the fallback report never matches
  // the dropped 'attempted' capture or a global handler capture of the original.
  if (value instanceof Error) {
    return cloneErrorChainForRecapture(value, 0)
  }
  if (typeof value === 'string') {
    return `${value}${RECAPTURE_SUFFIX}`
  }
  if (value && typeof value === 'object') {
    const copy = { ...(value as Record<string, unknown>) }
    delete copy.__sentry_captured__
    if (typeof copy.message === 'string') {
      copy.message = `${copy.message}${RECAPTURE_SUFFIX}`
    }
    return copy
  }
  return value
}

/** Cancel any pending unrecovered-reload fallback timer (e.g. on pagehide or teardown). */
export function cancelUnrecoveredReloadFallback(): void {
  const cancel = cancelPendingReloadFallback
  cancelPendingReloadFallback = null
  cancel?.()
}

/**
 * True while this document's reload is in flight and its unrecovered-reload
 * fallback has not yet fired or been cancelled. Further chunk failures the
 * reload handler recognized on the same stale page (for example sibling chunks
 * of one route) are then covered by that reload: silent if it succeeds,
 * reported once by the fallback if not. A capture no handler decided is never
 * covered: the fallback reports only the failure that started the reload.
 */
export function isChunkReloadInFlight(): boolean {
  return cancelPendingReloadFallback !== null
}

interface AbortSignalLike {
  readonly aborted: boolean
  addEventListener(type: 'abort', listener: () => void): void
  removeEventListener(type: 'abort', listener: () => void): void
}

/**
 * What the reload call revealed about its navigation:
 * - 'aborted': it was cancelled before the document could be replaced, for
 *   example by a dismissed beforeunload prompt.
 * - 'started': it is in flight; the old document stays active until the new
 *   response commits, however long that takes.
 * - 'unknown': the browser has no Navigation API.
 */
type ReloadNavigation =
  | { state: 'aborted' }
  | { state: 'started'; signal: AbortSignalLike }
  | { state: 'unknown' }

function getNavigationApi(): EventTarget | null {
  try {
    const navigation = (window as { navigation?: unknown }).navigation
    return navigation &&
      typeof (navigation as EventTarget).addEventListener === 'function'
      ? (navigation as EventTarget)
      : null
  } catch {
    return null
  }
}

function readNavigateSignal(event: Event): AbortSignalLike | null {
  const { navigationType, signal } = event as {
    navigationType?: unknown
    signal?: Partial<AbortSignalLike>
  }
  if (
    navigationType !== 'reload' ||
    !signal ||
    typeof signal.aborted !== 'boolean' ||
    typeof signal.addEventListener !== 'function' ||
    typeof signal.removeEventListener !== 'function'
  ) {
    return null
  }
  return signal as AbortSignalLike
}

/** Reload, observing the navigate event that location.reload() fires synchronously. */
function reloadAndObserveNavigation(): ReloadNavigation {
  const navigation = getNavigationApi()
  let signal: AbortSignalLike | null = null
  const onNavigate = (event: Event) => {
    signal ??= readNavigateSignal(event)
  }
  navigation?.addEventListener('navigate', onNavigate)
  try {
    window.location.reload()
  } finally {
    navigation?.removeEventListener('navigate', onNavigate)
  }
  const observed = signal as AbortSignalLike | null
  if (!observed) {
    return { state: 'unknown' }
  }
  return observed.aborted
    ? { state: 'aborted' }
    : { state: 'started', signal: observed }
}

function scheduleUnrecoveredReloadFallback(
  value: unknown,
  navigation: ReloadNavigation
): void {
  cancelUnrecoveredReloadFallback()
  const report = () => {
    cancelUnrecoveredReloadFallback()
    captureSentryException(cloneChunkErrorForRecapture(value), {
      tags: { chunk_reload: 'suppressed' }
    })
  }
  let timer = window.setTimeout(
    report,
    navigation.state === 'started'
      ? STARTED_RELOAD_FALLBACK_MS
      : UNRECOVERED_RELOAD_FALLBACK_MS
  )
  // A reload cancelled after it started (window.stop(), a superseding
  // navigation) aborts the signal. Allow the short delay so a superseding
  // navigation can still unload this document before anything is reported.
  // A response that never commits (such as a 204) gives no signal and falls
  // back to the long delay.
  const onAbort = () => {
    window.clearTimeout(timer)
    timer = window.setTimeout(report, UNRECOVERED_RELOAD_FALLBACK_MS)
  }
  const onPageHide = () => {
    cancelUnrecoveredReloadFallback()
  }
  if (navigation.state === 'started') {
    navigation.signal.addEventListener('abort', onAbort)
  }
  window.addEventListener('pagehide', onPageHide)
  cancelPendingReloadFallback = () => {
    window.clearTimeout(timer)
    window.removeEventListener('pagehide', onPageHide)
    if (navigation.state === 'started') {
      navigation.signal.removeEventListener('abort', onAbort)
    }
  }
}

/** 'suppressed' = already tried this build/session or storage unusable: show normal error UI. */
export function resolveChunkReloadOutcome(
  value: unknown,
  context?: ChunkErrorContext
): ChunkReloadOutcome {
  if (!isChunkLoadError(value, context)) {
    return 'ignored'
  }

  const storage = getSessionStorage()
  if (!storage) {
    return 'suppressed'
  }

  const key = sessionKey(resolveBuildId())

  // Storage can throw; escaping would replace the error boundary's fallback, and an
  // unpersisted guard could loop, so suppress.
  let alreadyAttempted: boolean
  try {
    alreadyAttempted = storage.getItem(key) === '1'
  } catch {
    return 'suppressed'
  }

  if (alreadyAttempted) {
    return 'suppressed'
  }

  try {
    storage.setItem(key, '1')
  } catch {
    return 'suppressed'
  }

  const navigation = reloadAndObserveNavigation()
  if (navigation.state === 'aborted') {
    // The reload was cancelled before it could start (for example the user
    // dismissed a beforeunload prompt). The guard stays set, so this is the
    // build session's one reload: report it now and show the error UI.
    return 'suppressed'
  }
  scheduleUnrecoveredReloadFallback(value, navigation)
  return 'attempted'
}

type ResolvedChunkOutcome = 'attempted' | 'suppressed'
type RecordedChunkOutcome = ResolvedChunkOutcome | 'unreloaded'

interface ChunkOccurrenceRecord {
  outcome: RecordedChunkOutcome
  taggedTag?: ResolvedChunkOutcome
  handlerBound: boolean
  globalBound: boolean
  taggedBound: boolean
  taggedProcessed: boolean
  globalProcessed: boolean
  /** A global-handler capture is waiting for the handler's decision. */
  globalDeferred: boolean
}

const MAX_STRING_TRACKING_ENTRIES = 64
const MAX_OCCURRENCES_PER_KEY = 64

const objectChunkOccurrences = new WeakMap<object, ChunkOccurrenceRecord[]>()
const stringChunkOccurrences = new Map<string, ChunkOccurrenceRecord[]>()

function evictOldestMapEntry<K, V>(map: Map<K, V>, maxEntries: number): void {
  if (map.size < maxEntries) return
  const oldestKey = map.keys().next().value
  if (oldestKey !== undefined) {
    map.delete(oldestKey)
  }
}

function getExistingOccurrenceQueue(
  value: unknown
): ChunkOccurrenceRecord[] | undefined {
  if (value && typeof value === 'object') {
    return objectChunkOccurrences.get(value)
  }
  if (typeof value === 'string') {
    return stringChunkOccurrences.get(value)
  }
  return undefined
}

function getOrCreateOccurrenceQueue(
  value: unknown
): ChunkOccurrenceRecord[] | null {
  if (value && typeof value === 'object') {
    let queue = objectChunkOccurrences.get(value)
    if (!queue) {
      queue = []
      objectChunkOccurrences.set(value, queue)
    }
    return queue
  }
  if (typeof value === 'string') {
    let queue = stringChunkOccurrences.get(value)
    if (!queue) {
      evictOldestMapEntry(stringChunkOccurrences, MAX_STRING_TRACKING_ENTRIES)
      queue = []
      stringChunkOccurrences.set(value, queue)
    }
    return queue
  }
  return null
}

function pushBoundedOccurrence(
  queue: ChunkOccurrenceRecord[],
  record: ChunkOccurrenceRecord
): void {
  if (queue.length >= MAX_OCCURRENCES_PER_KEY) {
    queue.shift()
  }
  queue.push(record)
}

function removeOccurrenceFromQueue(
  value: unknown,
  record: ChunkOccurrenceRecord
): void {
  const queue = getExistingOccurrenceQueue(value)
  if (!queue) return
  const index = queue.indexOf(record)
  if (index !== -1) {
    queue.splice(index, 1)
  }
  if (queue.length === 0 && typeof value === 'string') {
    stringChunkOccurrences.delete(value)
  }
}

function readFallbackSessionOutcome(): ResolvedChunkOutcome {
  const storage = getSessionStorage()
  if (!storage) {
    return 'suppressed'
  }
  try {
    return storage.getItem(sessionKey(resolveBuildId())) === '1'
      ? 'suppressed'
      : 'attempted'
  } catch {
    return 'suppressed'
  }
}

// A global capture no handler decided must never be dropped as 'attempted':
// for example a nested chunk cause that handleChunkLoadError ignores. The
// recorded outcome follows the guard so a handler that decides the same
// occurrence later is recognised as a duplicate.
function readUnhandledGlobalOutcome(): RecordedChunkOutcome {
  return readFallbackSessionOutcome() === 'suppressed'
    ? 'suppressed'
    : 'unreloaded'
}

/**
 * Resolution of a global capture that no chunk handler decided. With the guard
 * set it is reported as 'suppressed' but, unlike a failure the handler
 * recognized, it is not covered by an in-flight reload's fallback, which
 * reports only the failure that started the reload.
 */
export const UNRECOGNIZED_SUPPRESSED = 'unrecognized-suppressed'

export type ChunkTelemetryResolution =
  RecordedChunkOutcome | typeof UNRECOGNIZED_SUPPRESSED

function toUnrecognizedResolution(
  outcome: RecordedChunkOutcome
): ChunkTelemetryResolution {
  return outcome === 'suppressed' ? UNRECOGNIZED_SUPPRESSED : outcome
}

function registerHandlerChunkOccurrence(
  value: unknown,
  outcome: ResolvedChunkOutcome
): ChunkOccurrenceRecord | null {
  const queue = getOrCreateOccurrenceQueue(value)
  if (!queue) return null

  const unmatchedGlobal = queue.find(
    (entry) => entry.globalBound && !entry.handlerBound
  )
  if (unmatchedGlobal) {
    unmatchedGlobal.handlerBound = true
    unmatchedGlobal.taggedTag = outcome
    return unmatchedGlobal
  }

  const record: ChunkOccurrenceRecord = {
    outcome,
    taggedTag: outcome,
    handlerBound: true,
    globalBound: false,
    taggedBound: false,
    taggedProcessed: false,
    globalProcessed: false,
    globalDeferred: false
  }
  pushBoundedOccurrence(queue, record)
  return record
}

/**
 * Correlate a single tagged or global-handler chunk capture per occurrence so
 * concurrent same-text or shared-reference failures preserve each occurrence's
 * attempted/suppressed outcome without dropping warnings.
 *
 * 'deferred' means a global handler saw the failure before handleChunkLoadError
 * decided it. The chunk listeners run later in the same event dispatch, so the
 * caller must wait one task and then call settleDeferredGlobalChunkEvent().
 */
export function resolveChunkTelemetryEvent(
  value: unknown,
  options: { existingTag?: string; isGlobalHandler: boolean }
): 'duplicate' | 'deferred' | ChunkTelemetryResolution | undefined {
  const { existingTag, isGlobalHandler } = options

  if (existingTag === 'attempted' || existingTag === 'suppressed') {
    const queue = getExistingOccurrenceQueue(value)
    const matched =
      queue?.find(
        (entry) =>
          !entry.taggedBound &&
          (entry.taggedTag === existingTag ||
            (!entry.handlerBound && entry.outcome === existingTag))
      ) ?? queue?.find((entry) => !entry.taggedBound && !entry.handlerBound)

    if (matched) {
      matched.taggedBound = true
      matched.taggedProcessed = true
      // A deferred global capture of this occurrence reports the handler's
      // outcome once it settles, so it is the single event.
      if (matched.globalDeferred) {
        return 'duplicate'
      }
      // Drop the tagged capture when the global capture already reported this
      // same outcome, or when an attempted reload was already preserved as
      // unreloaded before the handler ran.
      if (
        matched.globalProcessed &&
        (matched.outcome === existingTag ||
          (matched.outcome === 'unreloaded' && existingTag === 'attempted'))
      ) {
        removeOccurrenceFromQueue(value, matched)
        return 'duplicate'
      }
      if (matched.globalBound) {
        removeOccurrenceFromQueue(value, matched)
      }
      return existingTag
    }

    const createdQueue = getOrCreateOccurrenceQueue(value)
    if (createdQueue) {
      pushBoundedOccurrence(createdQueue, {
        outcome: existingTag,
        taggedTag: existingTag,
        handlerBound: true,
        globalBound: false,
        taggedBound: true,
        taggedProcessed: true,
        globalProcessed: false,
        globalDeferred: false
      })
    }
    return existingTag
  }

  if (existingTag === undefined && isGlobalHandler) {
    const queue = getExistingOccurrenceQueue(value)
    const matched = queue?.find((entry) => !entry.globalBound)
    if (matched) {
      matched.globalBound = true
      if (matched.taggedProcessed) {
        matched.globalProcessed = true
        removeOccurrenceFromQueue(value, matched)
        return 'duplicate'
      }
      if (value instanceof Error) {
        removeOccurrenceFromQueue(value, matched)
      } else {
        matched.globalProcessed = true
      }
      return matched.outcome
    }

    // No handler has decided this occurrence yet. Sending now would report a
    // reload that is about to succeed; wait for the handler's decision.
    const createdQueue = getOrCreateOccurrenceQueue(value)
    if (!createdQueue) {
      return toUnrecognizedResolution(readUnhandledGlobalOutcome())
    }
    pushBoundedOccurrence(createdQueue, {
      outcome: 'unreloaded',
      handlerBound: false,
      globalBound: true,
      taggedBound: false,
      taggedProcessed: false,
      globalProcessed: false,
      globalDeferred: true
    })
    return 'deferred'
  }

  return undefined
}

/**
 * Resolve a global capture that resolveChunkTelemetryEvent() deferred: the
 * handler's outcome when it decided the occurrence, otherwise the capture is
 * preserved because nothing else will report it.
 */
export function settleDeferredGlobalChunkEvent(
  value: unknown
): ChunkTelemetryResolution {
  const record = getExistingOccurrenceQueue(value)?.find(
    (entry) => entry.globalDeferred
  )
  if (!record) {
    return toUnrecognizedResolution(readUnhandledGlobalOutcome())
  }
  record.globalDeferred = false
  record.globalProcessed = true
  if (record.handlerBound && record.taggedTag !== undefined) {
    record.outcome = record.taggedTag
    // Sentry skips the handler's capture of an Error object it already
    // captured, so no tagged capture will arrive to consume this record.
    if (record.taggedProcessed || value instanceof Error) {
      removeOccurrenceFromQueue(value, record)
    }
    return record.outcome
  }
  // Keep the record so a handler that runs later binds to it and its
  // attempted capture is recognised as a duplicate of this report.
  record.outcome = readUnhandledGlobalOutcome()
  return toUnrecognizedResolution(record.outcome)
}

export function handleChunkLoadError(
  value: unknown,
  context?: ChunkErrorContext
): ChunkReloadOutcome {
  const outcome = resolveChunkReloadOutcome(value, context)
  if (outcome === 'attempted' || outcome === 'suppressed') {
    const registered = registerHandlerChunkOccurrence(value, outcome)
    if (outcome === 'attempted' && registered?.globalProcessed) {
      // A global capture already reported this failure before the handler
      // ran; cancel the unrecovered fallback to avoid a duplicate event.
      cancelUnrecoveredReloadFallback()
    }
    const captured = captureSentryException(value, {
      tags: { chunk_reload: outcome }
    })
    // Keep a record a global capture is bound to: it settles from it.
    if (captured === false && registered && !registered.globalBound) {
      removeOccurrenceFromQueue(value, registered)
    }
  }
  return outcome
}

function handleWindowError(event: ErrorEvent): void {
  handleChunkLoadError(event.error ?? event.message, {
    resourceFilename:
      typeof event.filename === 'string' ? event.filename : undefined
  })
}

function handleUnhandledRejection(event: PromiseRejectionEvent): void {
  handleChunkLoadError(event.reason)
}

let listenersInstalled = false

/** Idempotent (Fast Refresh may re-run it). */
export function initChunkReloadListeners(): () => void {
  if (typeof window === 'undefined' || listenersInstalled) {
    return () => {}
  }

  listenersInstalled = true
  window.addEventListener('error', handleWindowError)
  window.addEventListener('unhandledrejection', handleUnhandledRejection)

  return () => {
    cancelUnrecoveredReloadFallback()
    window.removeEventListener('error', handleWindowError)
    window.removeEventListener('unhandledrejection', handleUnhandledRejection)
    listenersInstalled = false
  }
}

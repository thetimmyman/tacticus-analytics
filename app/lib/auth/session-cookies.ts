import type { CookieOptions } from '@supabase/ssr'

const LOOPBACK_HOSTS = new Set(['localhost', '127.0.0.1', '::1', '[::1]'])

const DEFAULT_APEX_DOMAIN = 'tacticusanalytics.com'

const BASE64_COOKIE_PREFIX = 'base64-'

/** Matches @supabase/ssr DEFAULT_COOKIE_OPTIONS.maxAge (400 days). */
export const SESSION_COOKIE_MAX_AGE_SECONDS = 400 * 24 * 60 * 60

export const NO_STORE_AUTH_HEADERS: Record<string, string> = {
  'Cache-Control': 'private, no-cache, no-store, must-revalidate, max-age=0',
  Expires: '0',
  Pragma: 'no-cache'
}

export interface AppOriginEnv {
  NEXT_PUBLIC_APP_URL?: string
  NEXT_PUBLIC_DOMAIN?: string
}

export interface CookieEntry {
  name: string
  value: string
}

export interface DecodedSessionCookie {
  accessToken: string
  refreshToken: string
  expiresAt: number | null
}

export interface ReconciledSessionCookies {
  /** Cookie entries with duplicate auth session copies collapsed to the freshest valid session. */
  entries: CookieEntry[]
  /** True when the input held duplicate or mixed chunked/unchunked auth session cookies. */
  hasDuplicates: boolean
  /** True when duplicate or obsolete auth session cookie names should be cleared. */
  needsCleanup: boolean
  /** Cookie entries for the winning valid session (empty when none decoded as a valid session). */
  winningSessionCookies: CookieEntry[]
  /** Auth session cookie names present in the input that do not belong to the winning session. */
  obsoleteChunkNames: string[]
  /** Unique auth session cookie names seen in the input. */
  allSessionCookieNames: string[]
  /** Unix timestamp (seconds) when the winning session's access token expires, if known. */
  expiresAt: number | null
}

/**
 * Apex hostname of the configured public origin: NEXT_PUBLIC_APP_URL first,
 * then NEXT_PUBLIC_DOMAIN, then the production apex. Loopback origins are
 * skipped so a desktop/dev APP_URL cannot narrow the production cookie domain.
 */
export function configuredApexDomain(
  env: AppOriginEnv = process.env as AppOriginEnv
): string {
  for (const candidate of [env.NEXT_PUBLIC_APP_URL, env.NEXT_PUBLIC_DOMAIN]) {
    if (!candidate) continue
    try {
      const hostname = new URL(
        candidate.includes('://') ? candidate : `https://${candidate}`
      ).hostname
      if (hostname && !isLoopbackOrigin(hostname)) return hostname
    } catch {
      // Unparsable candidate: fall through to the next configured source.
    }
  }
  return DEFAULT_APEX_DOMAIN
}

/**
 * Cross-subdomain session sharing needs an explicit Domain attribute, but only
 * when the request host actually belongs to the configured apex: any other host
 * (preview deployments, LAN IPs) must keep a host-only cookie, because browsers
 * drop a Set-Cookie whose Domain is not a suffix of the request host.
 */
export function resolveSessionCookieDomain(
  hostname: string,
  env: AppOriginEnv = process.env as AppOriginEnv
): string | undefined {
  if (!hostname || isLoopbackOrigin(hostname)) return undefined
  const apex = configuredApexDomain(env)
  return hostname === apex || hostname.endsWith(`.${apex}`)
    ? `.${apex}`
    : undefined
}

/** Extracts a hostname from a URL or bare host[:port] string and resolves its cookie domain. */
export function resolveSessionCookieDomainFromUrl(
  urlOrHost: string | undefined,
  env: AppOriginEnv = process.env as AppOriginEnv
): string | undefined {
  if (!urlOrHost) return undefined
  try {
    const hostname = new URL(
      urlOrHost.includes('://') ? urlOrHost : `https://${urlOrHost}`
    ).hostname
    return resolveSessionCookieDomain(hostname, env)
  } catch {
    return undefined
  }
}

/** Loopback is served over plain http, where a Secure cookie would never come back. */
export function isLoopbackOrigin(value: string | undefined): boolean {
  if (!value) return false
  let hostname: string
  try {
    hostname = new URL(value.includes('://') ? value : `https://${value}`)
      .hostname
  } catch {
    return false
  }
  return LOOPBACK_HOSTS.has(hostname) || hostname.endsWith('.localhost')
}

/**
 * Supabase SSR keeps session cookies browser-readable (httpOnly false) so the client can
 * refresh them; only SameSite and Secure are enforced here. `httpOnly` is left untouched.
 * Production forces Secure on; elsewhere an explicit `secure: true` is preserved, never dropped.
 */
export function hardenSessionCookieOptions(
  options: CookieOptions,
  hostOrOrigin: string | undefined
): CookieOptions {
  const secureInProduction =
    process.env.NODE_ENV === 'production' && !isLoopbackOrigin(hostOrOrigin)
  return {
    ...options,
    sameSite: 'lax',
    secure: secureInProduction || options.secure === true
  }
}

/** Options for expiring a host-only counterpart cookie (deliberately omits `domain`). */
export function buildHostOnlyCookieClearOptions(
  hostOrOrigin: string | undefined,
  secure?: boolean
): CookieOptions {
  const base: CookieOptions = {
    path: '/',
    httpOnly: false,
    maxAge: 0,
    expires: new Date(0),
    ...(secure !== undefined ? { secure } : {})
  }
  return hardenSessionCookieOptions(base, hostOrOrigin)
}

/**
 * Matches only the session token cookie (`<storageKey>`) and its canonical
 * non-zero-padded numeric chunks (`<storageKey>.0`, `<storageKey>.1`, ...),
 * matching @supabase/ssr's CHUNK_LIKE_REGEX. Never matches PKCE verifiers
 * (`<storageKey>-code-verifier`) or zero-padded names like `.00`.
 */
export function isSessionCookieName(name: string, storageKey: string): boolean {
  if (name === storageKey) return true
  if (!name.startsWith(`${storageKey}.`)) return false
  const suffix = name.slice(storageKey.length + 1)
  return /^(0|[1-9]\d*)$/.test(suffix)
}

function safeDecodeURIComponent(value: string): string {
  if (!value.includes('%')) return value
  try {
    return decodeURIComponent(value)
  } catch {
    return value
  }
}

/**
 * Parses a raw `Cookie` header or `document.cookie` string into ordered
 * name/value pairs while preserving duplicate cookie names (unlike `cookie.parse`
 * which keeps the first occurrence and `NextRequest.cookies` which keeps the last).
 */
export function parseCookieEntries(
  cookieHeader: string | null | undefined
): CookieEntry[] {
  if (!cookieHeader) return []
  const entries: CookieEntry[] = []
  const parts = cookieHeader.split(';')
  for (const rawPart of parts) {
    const part = rawPart.trim()
    if (!part) continue
    const eqIndex = part.indexOf('=')
    if (eqIndex <= 0) continue
    const name = part.slice(0, eqIndex).trim()
    if (!name) continue
    let rawValue = part.slice(eqIndex + 1).trim()
    if (
      rawValue.length >= 2 &&
      rawValue.startsWith('"') &&
      rawValue.endsWith('"')
    ) {
      rawValue = rawValue.slice(1, -1)
    }
    entries.push({
      name,
      value: safeDecodeURIComponent(rawValue)
    })
  }
  return entries
}

function decodeBase64UrlToUtf8(encoded: string): string | null {
  try {
    const normalized = encoded.replace(/-/g, '+').replace(/_/g, '/')
    const padLength = (4 - (normalized.length % 4)) % 4
    const padded = normalized + '='.repeat(padLength)
    const binary = atob(padded)
    const bytes = new Uint8Array(binary.length)
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i)
    }
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes)
  } catch {
    return null
  }
}

function readJwtExp(accessToken: string): number | null {
  const segments = accessToken.split('.')
  if (segments.length < 2 || !segments[1]) return null
  const decoded = decodeBase64UrlToUtf8(segments[1])
  if (!decoded) return null
  try {
    const payload = JSON.parse(decoded) as { exp?: unknown }
    return typeof payload.exp === 'number' && Number.isFinite(payload.exp)
      ? payload.exp
      : null
  } catch {
    return null
  }
}

/**
 * Decodes a @supabase/ssr session cookie payload (`base64-...` or raw JSON).
 * Returns null if base64url decoding, UTF-8 decoding, JSON parsing, or basic
 * session shape validation fails (for example, mismatched chunks from two writes).
 */
export function decodeSessionCookiePayload(
  encoded: string
): DecodedSessionCookie | null {
  if (!encoded) return null
  const jsonText = encoded.startsWith(BASE64_COOKIE_PREFIX)
    ? decodeBase64UrlToUtf8(encoded.slice(BASE64_COOKIE_PREFIX.length))
    : encoded
  if (!jsonText) return null

  let parsed: unknown
  try {
    parsed = JSON.parse(jsonText)
  } catch {
    return null
  }
  if (!parsed || typeof parsed !== 'object') return null

  const candidate = parsed as {
    access_token?: unknown
    refresh_token?: unknown
    expires_at?: unknown
  }
  if (
    typeof candidate.access_token !== 'string' ||
    !candidate.access_token ||
    typeof candidate.refresh_token !== 'string' ||
    !candidate.refresh_token
  ) {
    return null
  }

  const expiresAt =
    typeof candidate.expires_at === 'number' &&
    Number.isFinite(candidate.expires_at)
      ? candidate.expires_at
      : readJwtExp(candidate.access_token)

  return {
    accessToken: candidate.access_token,
    refreshToken: candidate.refresh_token,
    expiresAt
  }
}

interface SessionCandidate {
  cookies: CookieEntry[]
  decoded: DecodedSessionCookie
  orderIndex: number
  isCrossLane: boolean
}

const MAX_SESSION_CHUNKS = 16
const MAX_OCCURRENCES_PER_CHUNK = 4
const MAX_CHUNKS_FOR_CROSS_PAIRING = 6
const MAX_CROSS_PAIR_COMBINATIONS = 16

function collectChunkedCandidates(
  chunksByIndex: Map<number, Array<{ entry: CookieEntry; orderIndex: number }>>,
  hasDuplicates: boolean
): SessionCandidate[] {
  if (!chunksByIndex.has(0)) return []

  let sequentialCount = 0
  while (
    sequentialCount < MAX_SESSION_CHUNKS &&
    chunksByIndex.has(sequentialCount)
  ) {
    sequentialCount += 1
  }

  const sequences: Array<{
    seq: Array<{ entry: CookieEntry; orderIndex: number }>
    isCrossLane: boolean
  }> = []
  const seenKeys = new Set<string>()
  const addSequence = (
    seq: Array<{ entry: CookieEntry; orderIndex: number }>,
    isCrossLane: boolean
  ) => {
    if (seq.length === 0) return
    const sig = seq
      .map((item) => `${item.orderIndex}:${item.entry.name}`)
      .join('|')
    if (seenKeys.has(sig)) return
    seenKeys.add(sig)
    sequences.push({ seq, isCrossLane })
  }

  // Positional lanes first: cookies created together usually share index order.
  const maxLane = Math.min(
    MAX_OCCURRENCES_PER_CHUNK,
    Math.max(
      ...Array.from(
        { length: sequentialCount },
        (_, i) => chunksByIndex.get(i)?.length ?? 0
      )
    )
  )
  for (let lane = 0; lane < maxLane; lane += 1) {
    const seq: Array<{ entry: CookieEntry; orderIndex: number }> = []
    for (let i = 0; i < sequentialCount; i += 1) {
      const group = chunksByIndex.get(i)
      const picked = group?.[lane]
      if (!picked) break
      seq.push(picked)
    }
    if (seq.length > 0) addSequence(seq, false)
  }

  // Bounded cross-lane pairing when chunk counts differ between scopes (for example,
  // copy A has 1 chunk `.0` and copy B has 2 chunks `.0` + `.1`).
  if (hasDuplicates && sequentialCount <= MAX_CHUNKS_FOR_CROSS_PAIRING) {
    const boundedGroups = Array.from({ length: sequentialCount }, (_, i) =>
      (chunksByIndex.get(i) ?? []).slice(0, MAX_OCCURRENCES_PER_CHUNK)
    )
    let generated = 0
    const walk = (
      idx: number,
      current: Array<{ entry: CookieEntry; orderIndex: number }>
    ) => {
      if (generated >= MAX_CROSS_PAIR_COMBINATIONS) return
      if (idx === boundedGroups.length) {
        generated += 1
        addSequence([...current], true)
        return
      }
      for (const item of boundedGroups[idx]!) {
        current.push(item)
        walk(idx + 1, current)
        current.pop()
        if (generated >= MAX_CROSS_PAIR_COMBINATIONS) return
      }
    }
    walk(0, [])
  }

  const candidates: SessionCandidate[] = []
  for (const { seq, isCrossLane } of sequences) {
    // Also test prefixes (e.g. if a 1-chunk copy shares `.0` with an older `.1` chunk).
    for (let len = seq.length; len >= 1; len -= 1) {
      const slice = seq.slice(0, len)
      const combined = slice.map((item) => item.entry.value).join('')
      const decoded = decodeSessionCookiePayload(combined)
      if (decoded) {
        candidates.push({
          cookies: slice.map((item) => item.entry),
          decoded,
          orderIndex: slice[slice.length - 1]!.orderIndex,
          isCrossLane
        })
      }
    }
  }

  return candidates
}

/**
 * Reconciles duplicate or mixed chunked/unchunked Supabase auth session cookies
 * into a single deterministic winner (the valid decodable session with the
 * highest `expires_at`), preventing server (last-wins) and browser (first-wins)
 * parsers from reading different generations of the same session.
 */
export function reconcileSessionCookies(
  entries: readonly CookieEntry[],
  storageKey: string
): ReconciledSessionCookies {
  const nonSessionEntries: CookieEntry[] = []
  const sessionEntries: Array<{ entry: CookieEntry; orderIndex: number }> = []
  const nameCounts = new Map<string, number>()
  const allSessionCookieNames: string[] = []
  let hasUnchunked = false
  let hasChunked = false

  entries.forEach((entry, orderIndex) => {
    if (!isSessionCookieName(entry.name, storageKey)) {
      nonSessionEntries.push(entry)
      return
    }
    sessionEntries.push({ entry, orderIndex })
    const prevCount = nameCounts.get(entry.name) ?? 0
    if (prevCount === 0) {
      allSessionCookieNames.push(entry.name)
    }
    nameCounts.set(entry.name, prevCount + 1)
    if (entry.name === storageKey) {
      hasUnchunked = true
    } else {
      hasChunked = true
    }
  })

  if (sessionEntries.length === 0) {
    return {
      entries: [...entries],
      hasDuplicates: false,
      needsCleanup: false,
      winningSessionCookies: [],
      obsoleteChunkNames: [],
      allSessionCookieNames: [],
      expiresAt: null
    }
  }

  let hasSameNameDuplicate = false
  for (const count of nameCounts.values()) {
    if (count > 1) {
      hasSameNameDuplicate = true
      break
    }
  }
  const hasDuplicates = hasSameNameDuplicate || (hasUnchunked && hasChunked)

  const candidates: SessionCandidate[] = []
  const chunksByIndex = new Map<
    number,
    Array<{ entry: CookieEntry; orderIndex: number }>
  >()

  for (const item of sessionEntries) {
    if (item.entry.name === storageKey) {
      const decoded = decodeSessionCookiePayload(item.entry.value)
      if (decoded) {
        candidates.push({
          cookies: [item.entry],
          decoded,
          orderIndex: item.orderIndex,
          isCrossLane: false
        })
      }
    } else {
      const chunkIndex = Number(item.entry.name.slice(storageKey.length + 1))
      if (Number.isInteger(chunkIndex) && chunkIndex >= 0) {
        const list = chunksByIndex.get(chunkIndex) ?? []
        list.push(item)
        chunksByIndex.set(chunkIndex, list)
      }
    }
  }

  candidates.push(...collectChunkedCandidates(chunksByIndex, hasDuplicates))

  let winner: SessionCandidate | null = null
  for (const candidate of candidates) {
    if (!winner) {
      winner = candidate
      continue
    }
    const candidateExp = candidate.decoded.expiresAt ?? -Infinity
    const winnerExp = winner.decoded.expiresAt ?? -Infinity
    if (
      candidateExp > winnerExp ||
      (candidateExp === winnerExp &&
        !candidate.isCrossLane &&
        winner.isCrossLane) ||
      (candidateExp === winnerExp &&
        candidate.isCrossLane === winner.isCrossLane &&
        candidate.orderIndex > winner.orderIndex)
    ) {
      winner = candidate
    }
  }

  if (winner) {
    const winnerNames = new Set(winner.cookies.map((cookie) => cookie.name))
    const obsoleteChunkNames = allSessionCookieNames.filter(
      (name) => !winnerNames.has(name)
    )
    const needsCleanup = hasDuplicates || obsoleteChunkNames.length > 0
    return {
      entries: needsCleanup
        ? [...nonSessionEntries, ...winner.cookies]
        : [...entries],
      hasDuplicates,
      needsCleanup,
      winningSessionCookies: winner.cookies,
      obsoleteChunkNames,
      allSessionCookieNames,
      expiresAt: winner.decoded.expiresAt
    }
  }

  // No candidate decoded as a valid JSON session (e.g. opaque tokens in tests or
  // corrupted cookies). Keep a single entry per cookie name (last occurrence wins).
  if (!hasSameNameDuplicate) {
    return {
      entries: [...entries],
      hasDuplicates,
      needsCleanup: false,
      winningSessionCookies: [],
      obsoleteChunkNames: [],
      allSessionCookieNames,
      expiresAt: null
    }
  }

  const dedupedSessionByName = new Map<string, CookieEntry>()
  for (const { entry } of sessionEntries) {
    dedupedSessionByName.set(entry.name, entry)
  }

  return {
    entries: [...nonSessionEntries, ...dedupedSessionByName.values()],
    hasDuplicates,
    needsCleanup: false,
    winningSessionCookies: [],
    obsoleteChunkNames: [],
    allSessionCookieNames,
    expiresAt: null
  }
}

/** Formats a Set-Cookie / document.cookie assignment string per RFC 6265. */
export function serializeSessionCookie(
  name: string,
  value: string,
  options: CookieOptions = {}
): string {
  const parts: string[] = [`${name}=${encodeURIComponent(value)}`]
  if (typeof options.maxAge === 'number' && Number.isFinite(options.maxAge)) {
    parts.push(`Max-Age=${Math.floor(options.maxAge)}`)
  }
  if (options.domain) {
    parts.push(`Domain=${options.domain}`)
  }
  if (options.path) {
    parts.push(`Path=${options.path}`)
  }
  if (
    options.expires instanceof Date &&
    !Number.isNaN(options.expires.getTime())
  ) {
    parts.push(`Expires=${options.expires.toUTCString()}`)
  } else if (
    typeof options.expires === 'number' &&
    Number.isFinite(options.expires)
  ) {
    parts.push(`Expires=${new Date(options.expires).toUTCString()}`)
  }
  if (options.httpOnly) {
    parts.push('HttpOnly')
  }
  if (options.secure) {
    parts.push('Secure')
  }
  if (options.sameSite) {
    if (options.sameSite === true) {
      parts.push('SameSite=Strict')
    } else if (typeof options.sameSite === 'string') {
      const normalized = options.sameSite.toLowerCase()
      if (normalized === 'lax') parts.push('SameSite=Lax')
      else if (normalized === 'strict') parts.push('SameSite=Strict')
      else if (normalized === 'none') parts.push('SameSite=None')
    }
  }
  return parts.join('; ')
}

export interface CookieWriteInput {
  name: string
  value: string
  options?: CookieOptions
}

export interface ServerSessionCookieHandler {
  getAll(): CookieEntry[]
  /**
   * Processes a @supabase/ssr `setAll` batch (which may be a partial delta of
   * changed chunks), updates the live in-memory cookie map, and returns the
   * ordered Set-Cookie headers to emit (host-only clears FIRST, obsolete chunk
   * clears, surviving unchanged chunks on the parent domain, then batch writes).
   */
  applySetAll(
    cookiesToSet: readonly CookieWriteInput[],
    responseHeaders?: Record<string, string>
  ): {
    setCookieHeaders: string[]
    responseHeaders: Record<string, string>
    liveCookies: CookieEntry[]
    removedNames: string[]
    touchedSession: boolean
  }
  /**
   * Emits Set-Cookie headers to heal duplicate or obsolete session cookies on a
   * verified session when no refresh occurred during the request.
   */
  buildDuplicateHealPlan(): {
    setCookieHeaders: string[]
    responseHeaders: Record<string, string>
    liveCookies: CookieEntry[]
    removedNames: string[]
  } | null
  getPendingSetCookies(): string[]
  getPendingResponseHeaders(): Record<string, string>
  readonly didWriteSessionCookies: boolean
}

/**
 * Shared cookie state machine for Next.js proxy and auth Route Handlers.
 * Keeps an in-memory map seeded from the reconciled request cookies so partial
 * @supabase/ssr chunk deltas never truncate surviving unchanged chunks, clears
 * leftover host-only duplicates and obsolete chunks cleanly, and emits ordered
 * Set-Cookie headers directly onto response headers without mutating Next.js's
 * name-keyed mutable cookie store.
 */
export function createServerSessionCookieHandler(params: {
  storageKey: string
  initialReconciled: ReconciledSessionCookies
  cookieDomain: string | undefined
  hostOrOrigin: string | undefined
}): ServerSessionCookieHandler {
  const { storageKey, initialReconciled, cookieDomain, hostOrOrigin } = params
  const liveMap = new Map<string, string>()
  for (const entry of initialReconciled.entries) {
    liveMap.set(entry.name, entry.value)
  }

  const latestHostOnlyByName = new Map<string, string>()
  const latestScopedByKey = new Map<string, string>()
  const pendingResponseHeaders: Record<string, string> = {}
  let didWriteSessionCookies = false

  const recordSetCookie = (
    name: string,
    domain: string | undefined,
    serialized: string
  ) => {
    if (!domain) {
      latestHostOnlyByName.set(name, serialized)
    } else {
      latestScopedByKey.set(`${name}\0${domain}`, serialized)
    }
  }

  const orderedSetCookies = (): string[] => [
    ...latestHostOnlyByName.values(),
    ...latestScopedByKey.values()
  ]

  const snapshotLive = (): CookieEntry[] =>
    Array.from(liveMap.entries()).map(([name, value]) => ({ name, value }))

  return {
    get didWriteSessionCookies() {
      return didWriteSessionCookies
    },

    getAll(): CookieEntry[] {
      return snapshotLive()
    },

    getPendingSetCookies(): string[] {
      return orderedSetCookies()
    },

    getPendingResponseHeaders(): Record<string, string> {
      return { ...pendingResponseHeaders }
    },

    applySetAll(
      cookiesToSet: readonly CookieWriteInput[],
      responseHeaders?: Record<string, string>
    ) {
      const batchResponseHeaders: Record<string, string> = {}
      const removedNames = new Set<string>()

      const headerSource =
        responseHeaders && Object.keys(responseHeaders).length > 0
          ? responseHeaders
          : cookiesToSet.some((c) => isSessionCookieName(c.name, storageKey))
            ? NO_STORE_AUTH_HEADERS
            : {}
      for (const [key, value] of Object.entries(headerSource)) {
        pendingResponseHeaders[key] = value
        batchResponseHeaders[key] = value
      }

      const writtenOrClearedNames = new Set<string>()
      let touchedSession = false
      for (const cookie of cookiesToSet) {
        if (isSessionCookieName(cookie.name, storageKey)) {
          touchedSession = true
        }
      }

      // Update liveMap strictly for the batch entries so surviving unchanged
      // chunks (for example `.1` when a chunked refresh updates only `.0`) stay intact.
      for (const { name, value, options } of cookiesToSet) {
        const isHostOnlyDelete =
          Boolean(cookieDomain) &&
          isSessionCookieName(name, storageKey) &&
          !options?.domain &&
          (options?.maxAge === 0 || value === '')
        if (isHostOnlyDelete) continue

        writtenOrClearedNames.add(name)
        const isClearing = !value || options?.maxAge === 0
        if (isClearing) {
          liveMap.delete(name)
          removedNames.add(name)
        } else {
          liveMap.set(name, value)
        }
      }

      if (touchedSession) {
        for (const obsoleteName of initialReconciled.obsoleteChunkNames) {
          if (!writtenOrClearedNames.has(obsoleteName)) {
            liveMap.delete(obsoleteName)
            removedNames.add(obsoleteName)
          }
        }
      }

      const survivingUnchangedSessionEntries: CookieEntry[] = []
      if (touchedSession) {
        for (const [name, value] of liveMap.entries()) {
          if (
            isSessionCookieName(name, storageKey) &&
            !writtenOrClearedNames.has(name)
          ) {
            survivingUnchangedSessionEntries.push({ name, value })
          }
        }
      }

      const hostOnlyClear = buildHostOnlyCookieClearOptions(hostOrOrigin)

      // Step A: clear host-only counterparts FIRST before writing parent-domain cookies.
      if (cookieDomain && touchedSession) {
        const hostOnlyClearNames = new Set<string>([
          ...initialReconciled.allSessionCookieNames
        ])
        for (const { name } of cookiesToSet) {
          if (isSessionCookieName(name, storageKey)) {
            hostOnlyClearNames.add(name)
          }
        }
        for (const { name } of survivingUnchangedSessionEntries) {
          hostOnlyClearNames.add(name)
        }
        for (const name of hostOnlyClearNames) {
          recordSetCookie(
            name,
            undefined,
            serializeSessionCookie(name, '', hostOnlyClear)
          )
        }
      }

      // Step B: clear obsolete chunks from mixed duplicate/unchunked cookies even when
      // @supabase/ssr did not see them in reconciled getAll().
      if (touchedSession && initialReconciled.obsoleteChunkNames.length > 0) {
        const obsoleteClearOptions = cookieDomain
          ? hardenSessionCookieOptions(
              {
                path: '/',
                httpOnly: false,
                maxAge: 0,
                expires: new Date(0),
                domain: cookieDomain
              },
              hostOrOrigin
            )
          : hostOnlyClear
        for (const obsoleteName of initialReconciled.obsoleteChunkNames) {
          if (writtenOrClearedNames.has(obsoleteName)) continue
          recordSetCookie(
            obsoleteName,
            cookieDomain,
            serializeSessionCookie(obsoleteName, '', obsoleteClearOptions)
          )
        }
      }

      // Step C: when parent-domain host-only clears were emitted on a delta refresh,
      // re-emit surviving unchanged chunks on the parent domain so host-only-only
      // or single-scope chunked sessions never lose their unchanged chunks.
      if (cookieDomain && survivingUnchangedSessionEntries.length > 0) {
        const domainWrite = hardenSessionCookieOptions(
          {
            path: '/',
            httpOnly: false,
            maxAge: SESSION_COOKIE_MAX_AGE_SECONDS,
            domain: cookieDomain
          },
          hostOrOrigin
        )
        for (const entry of survivingUnchangedSessionEntries) {
          recordSetCookie(
            entry.name,
            cookieDomain,
            serializeSessionCookie(entry.name, entry.value, domainWrite)
          )
        }
      }

      // Step D: emit the actual batch writes/clears.
      for (const { name, value, options } of cookiesToSet) {
        const isHostOnlyDelete =
          Boolean(cookieDomain) &&
          isSessionCookieName(name, storageKey) &&
          !options?.domain &&
          (options?.maxAge === 0 || value === '')
        if (isHostOnlyDelete) continue

        const hardened = hardenSessionCookieOptions(
          {
            ...options,
            ...(cookieDomain ? { domain: cookieDomain } : {})
          },
          hostOrOrigin
        )
        recordSetCookie(
          name,
          hardened.domain,
          serializeSessionCookie(name, value, hardened)
        )
      }

      if (touchedSession) {
        didWriteSessionCookies = true
      }

      return {
        setCookieHeaders: orderedSetCookies(),
        responseHeaders: batchResponseHeaders,
        liveCookies: snapshotLive(),
        removedNames: Array.from(removedNames),
        touchedSession
      }
    },

    buildDuplicateHealPlan() {
      if (
        didWriteSessionCookies ||
        !initialReconciled.needsCleanup ||
        initialReconciled.winningSessionCookies.length === 0
      ) {
        return null
      }

      const removedNames = new Set<string>(initialReconciled.obsoleteChunkNames)

      for (const obsoleteName of initialReconciled.obsoleteChunkNames) {
        liveMap.delete(obsoleteName)
      }
      for (const cookie of initialReconciled.winningSessionCookies) {
        liveMap.set(cookie.name, cookie.value)
      }

      for (const [key, value] of Object.entries(NO_STORE_AUTH_HEADERS)) {
        pendingResponseHeaders[key] = value
      }

      const hostOnlyClear = buildHostOnlyCookieClearOptions(hostOrOrigin)
      if (cookieDomain) {
        for (const name of initialReconciled.allSessionCookieNames) {
          recordSetCookie(
            name,
            undefined,
            serializeSessionCookie(name, '', hostOnlyClear)
          )
        }
        const domainClear = hardenSessionCookieOptions(
          {
            path: '/',
            httpOnly: false,
            maxAge: 0,
            expires: new Date(0),
            domain: cookieDomain
          },
          hostOrOrigin
        )
        for (const name of initialReconciled.obsoleteChunkNames) {
          recordSetCookie(
            name,
            cookieDomain,
            serializeSessionCookie(name, '', domainClear)
          )
        }
        const domainWrite = hardenSessionCookieOptions(
          {
            path: '/',
            httpOnly: false,
            maxAge: SESSION_COOKIE_MAX_AGE_SECONDS,
            domain: cookieDomain
          },
          hostOrOrigin
        )
        for (const cookie of initialReconciled.winningSessionCookies) {
          recordSetCookie(
            cookie.name,
            cookieDomain,
            serializeSessionCookie(cookie.name, cookie.value, domainWrite)
          )
        }
      } else {
        for (const name of initialReconciled.obsoleteChunkNames) {
          recordSetCookie(
            name,
            undefined,
            serializeSessionCookie(name, '', hostOnlyClear)
          )
        }
      }

      didWriteSessionCookies = true
      return {
        setCookieHeaders: orderedSetCookies(),
        responseHeaders: { ...NO_STORE_AUTH_HEADERS },
        liveCookies: snapshotLive(),
        removedNames: Array.from(removedNames)
      }
    }
  }
}

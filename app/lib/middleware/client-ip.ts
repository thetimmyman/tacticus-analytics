import type { NextRequest } from 'next/server'

const IPV4_OCTET_RE = /^(0|[1-9]\d{0,2})$/
const IPV6_HEXTET_RE = /^[0-9a-f]{1,4}$/
const PORT_RE = /^[1-9]\d{0,4}$/
const ZONE_ID_RE = /^[a-zA-Z0-9._%-]+$/

type Ipv4Octets = [number, number, number, number]
type ParsedIp = { normalized: string; isPrivate: boolean }

function isValidPort(portText: string): boolean {
  if (!PORT_RE.test(portText)) return false
  return Number(portText) <= 65535
}

function parseIpv4Octets(text: string): Ipv4Octets | null {
  const parts = text.split('.')
  if (parts.length !== 4) return null

  const octets: number[] = []
  for (const part of parts) {
    if (!IPV4_OCTET_RE.test(part)) return null
    const value = Number(part)
    if (value > 255) return null
    octets.push(value)
  }

  return octets as Ipv4Octets
}

function isPrivateOrInternalIpv4(octets: Ipv4Octets): boolean {
  const [a, b] = octets
  return (
    a === 10 || // 10.0.0.0/8 (RFC 1918)
    a === 127 || // 127.0.0.0/8 (loopback)
    a === 0 || // 0.0.0.0/8
    (a === 169 && b === 254) || // 169.254.0.0/16 (link-local)
    (a === 172 && b >= 16 && b <= 31) || // 172.16.0.0/12 (RFC 1918)
    (a === 192 && b === 168) || // 192.168.0.0/16 (RFC 1918)
    (a === 100 && b >= 64 && b <= 127) // 100.64.0.0/10 (RFC 6598 shared address space)
  )
}

function parseIpv6Side(side: string, allowIpv4Tail: boolean): number[] | null {
  if (side === '') return []
  const tokens = side.split(':')
  const hextets: number[] = []

  for (let index = 0; index < tokens.length; index++) {
    const token = tokens[index]!
    const isLast = index === tokens.length - 1
    if (allowIpv4Tail && isLast && token.includes('.')) {
      const octets = parseIpv4Octets(token)
      if (!octets) return null
      hextets.push((octets[0] << 8) | octets[1], (octets[2] << 8) | octets[3])
      continue
    }
    if (!IPV6_HEXTET_RE.test(token)) return null
    hextets.push(parseInt(token, 16))
  }

  return hextets
}

function parseIpv6Hextets(text: string): number[] | null {
  const lower = text.toLowerCase()
  if (!lower || lower.includes(':::')) return null

  const compressionSplit = lower.split('::')
  if (compressionSplit.length > 2) return null

  if (compressionSplit.length === 1) {
    const hextets = parseIpv6Side(compressionSplit[0]!, true)
    return hextets && hextets.length === 8 ? hextets : null
  }

  const left = parseIpv6Side(compressionSplit[0]!, false)
  const right = parseIpv6Side(compressionSplit[1]!, true)
  if (!left || !right) return null

  const missingZeros = 8 - (left.length + right.length)
  if (missingZeros < 1) return null

  return [...left, ...new Array<number>(missingZeros).fill(0), ...right]
}

function formatIpv6Canonical(hextets: number[]): string {
  let bestStart = -1
  let bestLen = 0
  let runStart = -1

  for (let index = 0; index <= hextets.length; index++) {
    if (index < hextets.length && hextets[index] === 0) {
      if (runStart === -1) runStart = index
    } else if (runStart !== -1) {
      const runLen = index - runStart
      if (runLen >= 2 && runLen > bestLen) {
        bestStart = runStart
        bestLen = runLen
      }
      runStart = -1
    }
  }

  if (bestStart === -1) {
    return hextets.map((value) => value.toString(16)).join(':')
  }

  const left = hextets
    .slice(0, bestStart)
    .map((value) => value.toString(16))
    .join(':')
  const right = hextets
    .slice(bestStart + bestLen)
    .map((value) => value.toString(16))
    .join(':')
  return `${left}::${right}`
}

function classifyIpv6(hextets: number[]): ParsedIp {
  const [h0, h1, h2, h3, h4, h5, h6, h7] = hextets as [
    number,
    number,
    number,
    number,
    number,
    number,
    number,
    number
  ]
  const firstFiveZero = h0 === 0 && h1 === 0 && h2 === 0 && h3 === 0 && h4 === 0

  // IPv4-mapped IPv6 (::ffff:0:0/96) in both hex and dotted-quad forms.
  if (firstFiveZero && h5 === 0xffff) {
    const octets: Ipv4Octets = [
      (h6 >> 8) & 0xff,
      h6 & 0xff,
      (h7 >> 8) & 0xff,
      h7 & 0xff
    ]
    return {
      normalized: octets.join('.'),
      isPrivate: isPrivateOrInternalIpv4(octets)
    }
  }

  // Unspecified (::), loopback (::1), unique-local (fc00::/7), link-local (fe80::/10).
  const isLoopbackOrUnspecified =
    firstFiveZero && h5 === 0 && h6 === 0 && (h7 === 0 || h7 === 1)
  const isUniqueLocal = (h0 & 0xfe00) === 0xfc00
  const isLinkLocal = (h0 & 0xffc0) === 0xfe80

  return {
    normalized: formatIpv6Canonical(hextets),
    isPrivate: isLoopbackOrUnspecified || isUniqueLocal || isLinkLocal
  }
}

function stripIpv6Zone(candidate: string): string | null {
  const percentIndex = candidate.indexOf('%')
  if (percentIndex === -1) return candidate
  const zone = candidate.slice(percentIndex + 1)
  if (!ZONE_ID_RE.test(zone)) return null
  return candidate.slice(0, percentIndex)
}

function parseClientIp(raw: string): ParsedIp | null {
  const trimmed = raw.trim()
  if (!trimmed) return null

  // Bracketed IPv6: [addr] or [addr]:port
  if (trimmed.startsWith('[')) {
    const closeBracket = trimmed.indexOf(']')
    if (closeBracket === -1) return null
    const remainder = trimmed.slice(closeBracket + 1)
    if (remainder.length > 0) {
      if (!remainder.startsWith(':') || !isValidPort(remainder.slice(1))) {
        return null
      }
    }
    const inner = stripIpv6Zone(trimmed.slice(1, closeBracket))
    if (!inner || !inner.includes(':')) return null
    const hextets = parseIpv6Hextets(inner)
    return hextets ? classifyIpv6(hextets) : null
  }

  // Plain IPv4 or IPv4:port (single colon, no IPv6 colons)
  const firstColon = trimmed.indexOf(':')
  const lastColon = trimmed.lastIndexOf(':')
  if (firstColon === -1) {
    const octets = parseIpv4Octets(trimmed)
    return octets
      ? {
          normalized: octets.join('.'),
          isPrivate: isPrivateOrInternalIpv4(octets)
        }
      : null
  }
  if (firstColon === lastColon) {
    const host = trimmed.slice(0, firstColon)
    const port = trimmed.slice(firstColon + 1)
    if (!isValidPort(port)) return null
    const octets = parseIpv4Octets(host)
    return octets
      ? {
          normalized: octets.join('.'),
          isPrivate: isPrivateOrInternalIpv4(octets)
        }
      : null
  }

  // Unbracketed IPv6 (with optional %zone)
  const withoutZone = stripIpv6Zone(trimmed)
  if (!withoutZone) return null
  const hextets = parseIpv6Hextets(withoutZone)
  return hextets ? classifyIpv6(hextets) : null
}

function resolveForwardedForIp(headerValue: string): string | null {
  const validHops: ParsedIp[] = []
  for (const rawHop of headerValue.split(',')) {
    const parsed = parseClientIp(rawHop)
    if (parsed) {
      validHops.push(parsed)
    }
  }

  if (validHops.length === 0) {
    return null
  }

  // Reverse proxies append the peer address on the right, so leftmost hops are
  // caller-spoofable. Walk right-to-left past internal proxy hops to find the
  // nearest public client address.
  for (let index = validHops.length - 1; index >= 0; index--) {
    const hop = validHops[index]!
    if (!hop.isPrivate) {
      return hop.normalized
    }
  }

  return validHops[validHops.length - 1]!.normalized
}

/**
 * Canonical client IP; never re-implement inline. Prefers a valid
 * `cf-connecting-ip`, then the rightmost valid non-private `x-forwarded-for`
 * hop (skipping malformed tokens and internal proxy hops), then a valid
 * `x-real-ip`, else `'unknown'`. Always returns a normalized port-free IP.
 *
 * Trust assumption: forwarding headers are only meaningful because the app is
 * reachable solely through the Cloudflare tunnel, which sets
 * `cf-connecting-ip` and appends to `x-forwarded-for`. If the origin were ever
 * exposed directly (NodePort, LAN, second ingress), a caller could choose these
 * headers and rotate or force rate-limit buckets; revisit this resolver (for
 * example a configured trusted-hop count) before adding any such path.
 */
export function getClientIp(request: Pick<NextRequest, 'headers'>): string {
  const cfRaw = request.headers.get('cf-connecting-ip')
  if (cfRaw) {
    const parsedCf = parseClientIp(cfRaw)
    if (parsedCf) return parsedCf.normalized
  }

  const forwarded = request.headers.get('x-forwarded-for')
  if (forwarded) {
    const resolved = resolveForwardedForIp(forwarded)
    if (resolved) return resolved
  }

  const realIpRaw = request.headers.get('x-real-ip')
  if (realIpRaw) {
    const parsedReal = parseClientIp(realIpRaw)
    if (parsedReal) return parsedReal.normalized
  }

  return 'unknown'
}

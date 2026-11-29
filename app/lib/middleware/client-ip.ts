import type { NextRequest } from 'next/server'

const IPV4_RE = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/
const IPV6_UNIQUE_LOCAL_RE = /^f[cd][0-9a-f]{2}:/
const IPV6_LINK_LOCAL_RE = /^fe[89ab][0-9a-f]:/

function parseIpv4Octets(ip: string): [number, number, number, number] | null {
  const match = IPV4_RE.exec(ip)
  if (!match) return null
  const octets: [number, number, number, number] = [
    Number(match[1]),
    Number(match[2]),
    Number(match[3]),
    Number(match[4])
  ]
  if (octets.some((octet) => octet > 255)) return null
  return octets
}

function isPrivateOrInternalIpv4(
  octets: [number, number, number, number]
): boolean {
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

function isPrivateOrInternalIp(rawIp: string): boolean {
  const normalized = rawIp
    .trim()
    .replace(/^\[|\]$/g, '')
    .split('%')[0]!
    .toLowerCase()

  const ipv4 = parseIpv4Octets(normalized)
  if (ipv4) {
    return isPrivateOrInternalIpv4(ipv4)
  }

  if (normalized === '::1' || normalized === '::') {
    return true
  }

  if (normalized.startsWith('::ffff:')) {
    const mapped = parseIpv4Octets(normalized.slice(7))
    if (mapped) {
      return isPrivateOrInternalIpv4(mapped)
    }
  }

  return (
    IPV6_UNIQUE_LOCAL_RE.test(normalized) || IPV6_LINK_LOCAL_RE.test(normalized)
  )
}

function resolveForwardedForIp(headerValue: string): string | null {
  const hops = headerValue
    .split(',')
    .map((hop) => hop.trim())
    .filter((hop) => hop.length > 0)

  if (hops.length === 0) {
    return null
  }

  // Reverse proxies append the peer address on the right, so leftmost hops are
  // caller-spoofable. Walk right-to-left past internal proxy hops to find the
  // nearest public client address.
  for (let index = hops.length - 1; index >= 0; index--) {
    const candidate = hops[index]!
    if (!isPrivateOrInternalIp(candidate)) {
      return candidate
    }
  }

  return hops[hops.length - 1]!
}

/**
 * Canonical client IP; never re-implement inline. Prefers `cf-connecting-ip`,
 * then the rightmost non-private `x-forwarded-for` hop (ignoring spoofed
 * leftmost hops and internal proxy hops), then `x-real-ip`, else `'unknown'`.
 */
export function getClientIp(request: Pick<NextRequest, 'headers'>): string {
  const cfIp = request.headers.get('cf-connecting-ip')?.trim()
  if (cfIp) return cfIp

  const forwarded = request.headers.get('x-forwarded-for')
  if (forwarded) {
    const resolved = resolveForwardedForIp(forwarded)
    if (resolved) return resolved
  }

  const realIp = request.headers.get('x-real-ip')?.trim()
  if (realIp) return realIp

  return 'unknown'
}

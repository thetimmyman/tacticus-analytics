import { exec } from 'child_process'
import { existsSync } from 'fs'
import { statfs } from 'fs/promises'
import http from 'http'
import https from 'https'
import { promisify } from 'util'

const execAsync = promisify(exec)

export type CheckResult = {
  status: 'pass' | 'fail'
  responseTime?: number
  details: Record<string, unknown>
}

type RpcArrayProbeResult = {
  probe: string
  status: 'pass' | 'fail'
  responseTime: number
  statusCode: number | null
  rowCount: number | null
  validBody: boolean
}

const PROBE_IDLE_TIMEOUT_MS = 3000
const PROBE_DEADLINE_MS = 4000
const PROBE_MAX_BODY_BYTES = 1024 * 1024
const PROBE_MAX_HEADER_BYTES = 64 * 1024
const PROBE_MAX_REDIRECTS = 5

export type HttpProbeResult = { statusCode: number | null; body: string }

// node:http with a fresh connection per probe, not Next's patched fetch or the shared undici pool,
// which are unreliable in long-running containers. Never rejects: statusCode is null when nothing
// answered. The body is read for 2xx only; redirects are followed on the same host only.
export function httpProbe(
  url: string,
  options: {
    headers?: Record<string, string>
    body?: string
    statusOnly?: boolean
  } = {}
): Promise<HttpProbeResult> {
  const { body, statusOnly } = options
  return new Promise((resolve) => {
    let request: http.ClientRequest | undefined
    let statusCode: number | null = null
    let chunks: Buffer[] = []
    let size = 0
    let settled = false
    const finish = () => {
      if (settled) return
      settled = true
      clearTimeout(deadline)
      request?.destroy()
      resolve({ statusCode, body: Buffer.concat(chunks).toString('utf8') })
    }
    const deadline = setTimeout(finish, PROBE_DEADLINE_MS)

    const send = (target: URL, redirectsLeft: number) => {
      const current = (target.protocol === 'https:' ? https : http).request(
        target,
        {
          method: body === undefined ? 'GET' : 'POST',
          agent: false,
          timeout: PROBE_IDLE_TIMEOUT_MS,
          maxHeaderSize: PROBE_MAX_HEADER_BYTES,
          headers: {
            'User-Agent': 'Wget',
            Accept: '*/*',
            ...options.headers,
            ...(body === undefined
              ? {}
              : { 'Content-Length': Buffer.byteLength(body) })
          }
        }
      )
      request = current
      let answered = false
      current.on('response', (response) => {
        answered = true
        statusCode = response.statusCode ?? null
        response.on('error', () => current === request && finish())
        if (statusOnly || statusCode === null) return finish()
        const { location } = response.headers
        if ([300, 301, 302, 303, 307, 308].includes(statusCode) && location) {
          const next = URL.parse(location, target)
          if (next?.hostname !== target.hostname || redirectsLeft === 0) {
            return finish()
          }
          current.destroy()
          return attempt(next, redirectsLeft - 1)
        }
        if (statusCode < 200 || statusCode >= 300) return finish()
        response.on('data', (chunk: Buffer) => {
          size += chunk.length
          if (size <= PROBE_MAX_BODY_BYTES) return void chunks.push(chunk)
          chunks = []
          finish()
        })
        response.on('close', finish)
      })
      current.on('timeout', finish)
      // A replaced (redirected) request must not end the probe.
      current.on('error', () => current === request && finish())
      current.on('close', () => current === request && !answered && finish())
      current.end(body)
    }

    // request() throws synchronously on a bad protocol or header value.
    const attempt = (target: string | URL, redirectsLeft: number) => {
      try {
        send(new URL(target), redirectsLeft)
      } catch {
        finish()
      }
    }
    attempt(url, PROBE_MAX_REDIRECTS)
  })
}

export function jsonArrayLength(value: unknown): number | null {
  const trimmed = typeof value === 'string' ? value.trim() : ''
  const arrayStart = trimmed.indexOf('[')
  if (arrayStart === -1) return null
  try {
    const parsed = JSON.parse(trimmed.slice(arrayStart))
    return Array.isArray(parsed) ? parsed.length : null
  } catch {
    return null
  }
}

export function getSupabaseKongUrl(): string {
  return (
    process.env.SUPABASE_INTERNAL_URL ||
    process.env.SUPABASE_URL ||
    process.env.NEXT_PUBLIC_SUPABASE_URL ||
    'http://supabase-kong:8000'
  )
}

export async function getDockerContainerStatus(): Promise<
  Record<string, string>
> {
  // Without a daemon to ask, don't start a shell to learn that.
  if (!process.env.DOCKER_HOST && !existsSync('/var/run/docker.sock')) {
    return {}
  }
  try {
    const { stdout } = await execAsync(
      'docker ps --format "{{.Names}}:{{.Status}}" 2>/dev/null || echo ""',
      { timeout: 5000 }
    )
    const containers: Record<string, string> = {}
    stdout
      .split('\n')
      .filter(Boolean)
      .forEach((line) => {
        const [name, status] = line.split(':')
        if (name && status) {
          containers[name] = status.includes('Up') ? 'running' : 'stopped'
        }
      })
    return containers
  } catch {
    return {}
  }
}

// As `df -h` prints sizes: 1024-based, one decimal, "0" for nothing.
function humanSize(bytes: number): string {
  if (bytes === 0) return '0'
  const units = ['', 'K', 'M', 'G', 'T', 'P', 'E']
  let unit = 0
  let whole = bytes
  let tenths = 0
  while (whole >= 1024) {
    tenths = Math.floor(((whole % 1024) * 10 + 512) / 1024)
    whole = Math.floor(whole / 1024)
    unit++
  }
  if (tenths >= 10) {
    whole++
    tenths = 0
  }
  return unit === 0 ? String(whole) : `${whole}.${tenths}${units[unit]}`
}

export async function getDiskSpace(): Promise<{
  used: string
  available: string
  percent: string
} | null> {
  try {
    const { bsize, blocks, bfree, bavail } = await statfs('/')
    const used = blocks - bfree
    const usable = used + bavail
    return {
      used: humanSize(used * bsize),
      available: humanSize(bavail * bsize),
      // Rounded to nearest, like the image's own BusyBox df.
      percent: `${usable > 0 ? Math.floor((used * 100 + Math.floor(usable / 2)) / usable) : 0}%`
    }
  } catch {
    return null
  }
}

export async function withTimeout<T>(
  promise: Promise<T>,
  timeoutMs: number,
  fallback: T
): Promise<T> {
  let timeoutHandle: NodeJS.Timeout
  const timeoutPromise = new Promise<T>((resolve) => {
    timeoutHandle = setTimeout(() => resolve(fallback), timeoutMs)
  })
  try {
    const result = await Promise.race([promise, timeoutPromise])
    clearTimeout(timeoutHandle!)
    return result
  } catch {
    clearTimeout(timeoutHandle!)
    return fallback
  }
}

async function runPostgrestArrayRpcProbe({
  kongUrl,
  anonKey,
  rpcName,
  probe,
  body
}: {
  kongUrl: string
  anonKey: string
  rpcName: string
  probe: string
  body: Record<string, unknown>
}): Promise<RpcArrayProbeResult> {
  const start = Date.now()
  const endpoint = `${kongUrl}/rest/v1/rpc/${rpcName}`
  const { statusCode, body: responseBody } = await httpProbe(endpoint, {
    headers: {
      apikey: anonKey,
      Authorization: `Bearer ${anonKey}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(body)
  })
  const rowCount = jsonArrayLength(responseBody)
  const validBody = rowCount !== null
  const passed =
    statusCode !== null && statusCode >= 200 && statusCode < 300 && validBody

  return {
    status: passed ? 'pass' : 'fail',
    responseTime: Date.now() - start,
    probe,
    statusCode,
    rowCount,
    validBody
  }
}

export async function checkMetricsDataLayer(
  kongUrl: string
): Promise<CheckResult> {
  const start = Date.now()
  const anonKey =
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || process.env.SUPABASE_ANON_KEY

  if (!anonKey) {
    return {
      status: 'fail',
      responseTime: Date.now() - start,
      details: {
        provider: 'rpc-dashboard-calculations',
        probes: [],
        error: 'Missing NEXT_PUBLIC_SUPABASE_ANON_KEY'
      }
    }
  }

  // Data-free RPC so the anon path is checked independently of data grants; a data-reading RPC would
  // make revoked anon EXECUTE a permanent false 'degraded'.
  const probes = await Promise.all([
    runPostgrestArrayRpcProbe({
      kongUrl,
      anonKey,
      rpcName: 'postgrest_anon_probe',
      probe: 'postgrest-rpc:postgrest_anon_probe',
      body: {}
    })
  ])
  const failedProbe = probes.find((probe) => probe.status === 'fail')

  return {
    status: failedProbe ? 'fail' : 'pass',
    responseTime: Date.now() - start,
    details: {
      provider: 'rpc-dashboard-calculations',
      probes,
      failedProbe: failedProbe?.probe ?? null,
      exercised: 'rpc-execution'
    }
  }
}

export async function checkAuthDependency(
  kongUrl: string
): Promise<CheckResult> {
  const start = Date.now()
  const anonKey =
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || process.env.SUPABASE_ANON_KEY

  if (!anonKey) {
    return {
      status: 'fail',
      responseTime: Date.now() - start,
      details: {
        provider: 'supabase-auth',
        probe: 'kong-auth-health',
        error: 'Missing NEXT_PUBLIC_SUPABASE_ANON_KEY'
      }
    }
  }

  const { statusCode } = await httpProbe(`${kongUrl}/auth/v1/health`, {
    headers: { apikey: anonKey, Authorization: `Bearer ${anonKey}` }
  })
  const passed = statusCode !== null && statusCode >= 200 && statusCode < 300

  return {
    status: passed ? 'pass' : 'fail',
    responseTime: Date.now() - start,
    details: {
      provider: 'supabase-auth',
      probe: 'kong-auth-health',
      statusCode
    }
  }
}

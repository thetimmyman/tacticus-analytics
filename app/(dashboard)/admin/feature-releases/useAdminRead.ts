'use client'
import { useEffect, useState } from 'react'

export async function readAdminData<T>(
  url: string,
  parse: (payload: unknown) => T,
  signal: AbortSignal
) {
  const response = await fetch(url, { cache: 'no-store', signal })
  if (!response.ok) throw new Error('Admin request failed')
  return parse(await response.json())
}
type ReadResult<T> =
  | { key: string; data: T; failed: false }
  | { key: string; data: null; failed: true }

// Never let rows, actions or errors from another query survive a new request.
// Ignore late providers even if a transport could not honour cancellation.
export function useAdminRead<T>(
  path: string | null,
  parse: (payload: unknown) => T,
  delay = 0
) {
  const [version, setVersion] = useState(0)
  const [result, setResult] = useState<ReadResult<T> | null>(null)
  const key = version + ' ' + path
  useEffect(() => {
    setResult(null)
    if (!path) return
    const controller = new AbortController()
    const expire = window.setTimeout(() => {
      controller.abort()
      setResult({ key, data: null, failed: true })
    }, 15000 + delay)
    async function read(url: string) {
      try {
        const data = await readAdminData(url, parse, controller.signal)
        if (!controller.signal.aborted) setResult({ key, data, failed: false })
      } catch {
        if (!controller.signal.aborted)
          setResult({ key, data: null, failed: true })
      } finally {
        window.clearTimeout(expire)
      }
    }
    const timer = window.setTimeout(() => void read(path), delay)
    return () => {
      controller.abort()
      window.clearTimeout(timer)
      window.clearTimeout(expire)
    }
  }, [path, key, parse, delay])
  const current = result?.key === key ? result : null
  return {
    data: current?.data ?? null,
    failed: current?.failed ?? false,
    refresh: () => setVersion((n) => n + 1),
    replace: (data: T) => setResult({ key, data, failed: false })
  }
}

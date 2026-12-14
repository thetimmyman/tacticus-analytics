'use client'

import { useCallback, useEffect, useRef, useState } from 'react'

const REFRESH_MS = 60_000
const TIMEOUT_MS = 15_000

interface Reading<T> {
  scope: string
  value: T | null
  unavailable: boolean
  checking: boolean
}

/** One request at a time per source. A missed poll must not turn a previously
 * confirmed update into either a recovery or a claim that no data exists. */
export function useStatusReading<T>(
  url: string,
  scope: string | null,
  parse: (value: unknown, scope: string) => T | null
) {
  const [reading, setReading] = useState<Reading<T> | null>(null)
  const reload = useRef<(() => void) | null>(null)
  const refresh = useCallback(() => reload.current?.(), [])
  useEffect(() => {
    if (scope === null) {
      setReading(null)
      return
    }
    let active: AbortController | null = null
    let timer: number | undefined
    const cancel = () => {
      window.clearTimeout(timer)
      active?.abort()
      active = null
    }
    const fail = (discard = false) => {
      setReading((previous) => ({
        scope,
        unavailable: true,
        checking: false,
        value: !discard && previous?.scope === scope ? previous.value : null
      }))
    }
    const check = async () => {
      if (active || document.visibilityState === 'hidden') return
      const controller = new AbortController()
      active = controller
      setReading((previous) => ({
        scope,
        checking: true,
        unavailable: previous?.scope === scope && previous.unavailable,
        value: previous?.scope === scope ? previous.value : null
      }))
      timer = window.setTimeout(() => {
        if (active !== controller) return
        cancel()
        fail()
      }, TIMEOUT_MS)
      try {
        const response = await fetch(url, {
          cache: 'no-store',
          credentials: 'include',
          signal: controller.signal
        })
        if (active !== controller) return
        if (!response.ok) {
          fail(response.status === 401 || response.status === 403)
          return
        }
        const value = parse(await response.json(), scope)
        if (active !== controller) return
        if (value == null) {
          fail(true)
          return
        }
        setReading({ scope, value, unavailable: false, checking: false })
      } catch {
        if (active === controller) fail()
      } finally {
        if (active === controller) {
          window.clearTimeout(timer)
          active = null
        }
      }
    }
    const onVisibility = () => {
      if (document.visibilityState === 'visible') void check()
    }
    const onShow = (event: PageTransitionEvent) => {
      if (event.persisted) void check()
    }
    reload.current = check
    void check()
    const interval = window.setInterval(check, REFRESH_MS)
    document.addEventListener('visibilitychange', onVisibility)
    window.addEventListener('online', check)
    window.addEventListener('pageshow', onShow)
    window.addEventListener('pagehide', cancel)
    window.addEventListener('beforeunload', cancel)
    return () => {
      reload.current = null
      cancel()
      window.clearInterval(interval)
      document.removeEventListener('visibilitychange', onVisibility)
      window.removeEventListener('online', check)
      window.removeEventListener('pageshow', onShow)
      window.removeEventListener('pagehide', cancel)
      window.removeEventListener('beforeunload', cancel)
    }
  }, [url, scope, parse])
  const current = reading?.scope === scope ? reading : null
  return {
    value: current?.value ?? null,
    unavailable: current?.unavailable ?? false,
    checking: current?.checking ?? scope !== null,
    refresh
  }
}

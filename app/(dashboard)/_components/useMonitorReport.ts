'use client'

import { useEffect, useRef, useState } from 'react'
import {
  parseReport,
  requestTimeout,
  refreshInterval,
  type MonitorReport
} from './monitor-report'

type Reading = {
  report: MonitorReport | null
  phase: 'checking' | 'ready' | 'unavailable' | 'denied'
}

export function useMonitorReport() {
  const [reading, setReading] = useState<Reading>({
    report: null,
    phase: 'checking'
  })
  const run = useRef<(() => void) | null>(null)
  useEffect(() => {
    let active: AbortController | null = null
    let timeout: ReturnType<typeof setTimeout>
    let next: ReturnType<typeof setTimeout>
    let due = 0

    function finish(phase: Reading['phase'], report?: MonitorReport) {
      clearTimeout(timeout)
      active = null
      setReading((previous) => ({
        phase,
        report: phase === 'denied' ? null : (report ?? previous.report)
      }))
      due = Date.now() + refreshInterval
      next = setTimeout(checkIfDue, refreshInterval)
    }
    function checkIfDue() {
      if (!document.hidden && Date.now() >= due) void read()
    }
    async function read() {
      if (active) return
      clearTimeout(next)
      const controller = new AbortController()
      active = controller
      setReading((previous) => ({ report: previous.report, phase: 'checking' }))
      timeout = setTimeout(() => {
        controller.abort()
        finish('unavailable')
      }, requestTimeout)
      try {
        const response = await fetch('/api/health/telemetry', {
          cache: 'no-store',
          signal: controller.signal
        })
        if (controller.signal.aborted) return
        if (
          response.status === 401 ||
          response.status === 403 ||
          response.redirected
        ) {
          finish('denied')
          return
        }
        const data: unknown = response.ok ? await response.json() : null
        if (controller.signal.aborted) return
        const report = parseReport(data, new Date().toISOString())
        if (report) finish('ready', report)
        else finish('unavailable')
      } catch {
        if (!controller.signal.aborted) finish('unavailable')
      }
    }
    run.current = read
    document.addEventListener('visibilitychange', checkIfDue)
    void read()
    return () => {
      run.current = null
      active?.abort()
      clearTimeout(timeout)
      clearTimeout(next)
      document.removeEventListener('visibilitychange', checkIfDue)
    }
  }, [])
  return { ...reading, refresh: () => run.current?.() }
}

'use client'
import { useCallback, useEffect, useRef, useState } from 'react'
import { readReport, addReport, type Report } from './status-report'
import { StatusReport } from './StatusReport'

const HEALTH_POLL_INTERVAL_MS = 30_000
const HEALTH_REQUEST_TIMEOUT_MS = 15_000

export default function StatusPageClient() {
  const [reports, setReports] = useState<Report[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const latestRequestIdRef = useRef(0)
  const activeControllerRef = useRef<AbortController | null>(null)
  const activeTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const isMountedRef = useRef(true)

  const fetchHealth = useCallback(async () => {
    const requestId = ++latestRequestIdRef.current
    if (activeTimeoutRef.current !== null) {
      clearTimeout(activeTimeoutRef.current)
      activeTimeoutRef.current = null
    }
    activeControllerRef.current?.abort()
    const controller = new AbortController()
    activeControllerRef.current = controller
    let timedOut = false

    const timeoutId = setTimeout(() => {
      if (activeTimeoutRef.current === timeoutId) {
        activeTimeoutRef.current = null
      }
      timedOut = true
      controller.abort()
      if (isMountedRef.current && requestId === latestRequestIdRef.current) {
        setError('The status check took too long.')
        setLoading(false)
      }
    }, HEALTH_REQUEST_TIMEOUT_MS)
    activeTimeoutRef.current = timeoutId

    setLoading(true)

    try {
      const response = await fetch('/api/health', {
        cache: 'no-store',
        signal: controller.signal
      })
      if (
        !isMountedRef.current ||
        timedOut ||
        controller.signal.aborted ||
        requestId !== latestRequestIdRef.current
      ) {
        return
      }
      if (!response.ok) {
        throw new Error(`Health check failed: ${response.status}`)
      }
      const data = readReport(await response.json())
      if (
        !isMountedRef.current ||
        timedOut ||
        controller.signal.aborted ||
        requestId !== latestRequestIdRef.current
      ) {
        return
      }
      if (!data) {
        setError('Could not read the service report.')
        return
      }
      setReports((previous) => addReport(previous, data))
      setError(null)
    } catch {
      if (!isMountedRef.current || requestId !== latestRequestIdRef.current) {
        return
      }
      if (timedOut) {
        setError('The status check took too long.')
        return
      }
      if (controller.signal.aborted) {
        return
      }
      setError('Could not reach the status service.')
    } finally {
      clearTimeout(timeoutId)
      if (activeTimeoutRef.current === timeoutId) {
        activeTimeoutRef.current = null
      }
      if (activeControllerRef.current === controller) {
        activeControllerRef.current = null
      }
      if (isMountedRef.current && requestId === latestRequestIdRef.current) {
        setLoading(false)
      }
    }
  }, [])

  useEffect(() => {
    isMountedRef.current = true
    void fetchHealth()
    const interval = setInterval(() => {
      void fetchHealth()
    }, HEALTH_POLL_INTERVAL_MS)
    return () => {
      isMountedRef.current = false
      latestRequestIdRef.current += 1
      if (activeTimeoutRef.current !== null) {
        clearTimeout(activeTimeoutRef.current)
        activeTimeoutRef.current = null
      }
      activeControllerRef.current?.abort()
      activeControllerRef.current = null
      clearInterval(interval)
    }
  }, [fetchHealth])

  return (
    <StatusReport
      reports={reports}
      error={error}
      loading={loading}
      intervalSeconds={HEALTH_POLL_INTERVAL_MS / 1000}
      refresh={() => void fetchHealth()}
    />
  )
}

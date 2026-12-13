'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { useHasMounted } from '@/app/lib/hooks/useHasMounted'
import {
  CheckCircle2,
  XCircle,
  AlertCircle,
  Clock,
  Database,
  Shield,
  Calculator,
  Server,
  Activity,
  ExternalLink,
  RefreshCw
} from 'lucide-react'

interface HealthCheck {
  status: 'pass' | 'fail'
  responseTime?: number
  details: Record<string, unknown>
}

interface HealthResponse {
  status: 'healthy' | 'degraded' | 'unhealthy'
  timestamp: string
  checks: {
    database?: HealthCheck
    auth?: HealthCheck
    calculations?: HealthCheck
  }
  memory?: {
    heapUsed: number
    heapTotal: number
    rss: number
    unit: string
  }
  uptime?: number
  environment?: string
  responseTime?: number
}

const HEALTH_POLL_INTERVAL_MS = 30_000
const HEALTH_REQUEST_TIMEOUT_MS = 15_000

const StatusIcon = ({
  status,
  historical = false
}: {
  status: 'pass' | 'fail' | 'unknown'
  historical?: boolean
}) => {
  if (historical) {
    return <Clock className="h-5 w-5 text-amber-400" />
  }
  switch (status) {
    case 'pass':
      return <CheckCircle2 className="h-5 w-5 text-emerald-400" />
    case 'fail':
      return <XCircle className="h-5 w-5 text-red-400" />
    default:
      return <AlertCircle className="h-5 w-5 text-secondary-wh40k" />
  }
}

const ServiceCard = ({
  name,
  icon: Icon,
  status,
  responseTime,
  details,
  historical = false
}: {
  name: string
  icon: React.ElementType
  status: 'pass' | 'fail' | 'unknown'
  responseTime?: number
  details?: string
  historical?: boolean
}) => (
  <article
    aria-label={name}
    className={`bg-card/50 border rounded-lg p-4 ${
      historical ? 'border-amber-500/40 opacity-80' : 'border-(--card-border)'
    }`}
  >
    <div className="flex items-center justify-between mb-2 gap-2">
      <div className="flex items-center gap-2 min-w-0">
        <Icon className="h-5 w-5 text-secondary-wh40k shrink-0" />
        <span className="font-medium text-primary-wh40k truncate">{name}</span>
      </div>
      <div className="flex items-center gap-2 shrink-0">
        {historical && (
          <span className="text-xs font-medium text-amber-300 bg-amber-500/15 px-2 py-0.5 rounded-full">
            Historical
          </span>
        )}
        <StatusIcon status={status} historical={historical} />
      </div>
    </div>
    <div className="flex items-center justify-between text-sm gap-2">
      <span className="text-secondary-wh40k">{details || 'No details'}</span>
      {responseTime !== undefined && (
        <span className="text-secondary-wh40k shrink-0">{responseTime}ms</span>
      )}
    </div>
  </article>
)

const readDetailString = (
  details: Record<string, unknown> | undefined,
  key: string
) => {
  const value = details?.[key]
  return typeof value === 'string' && value.trim() ? value : null
}

const failedCheckDetails = (
  check: HealthCheck | undefined,
  fallback: string
) => {
  if (!check) return fallback
  return (
    readDetailString(check.details, 'error') ||
    (readDetailString(check.details, 'failedProbe')
      ? `Failed probe: ${readDetailString(check.details, 'failedProbe')}`
      : null) ||
    (readDetailString(check.details, 'probe')
      ? `Probe: ${readDetailString(check.details, 'probe')}`
      : null) ||
    (readDetailString(check.details, 'provider')
      ? `${readDetailString(check.details, 'provider')} unavailable`
      : null) ||
    fallback
  )
}

const getCheckDetails = (
  check: HealthCheck | undefined,
  options: {
    passLabel: string
    loading: boolean
    error: string | null
    isHistorical: boolean
  }
) => {
  if (!check) {
    if (options.error && options.loading) return 'Retrying check...'
    if (options.error) return 'Unavailable'
    if (options.loading) return 'Checking...'
    return 'Status unavailable'
  }
  if (check.status === 'pass') {
    return options.isHistorical
      ? `${options.passLabel} (last known)`
      : options.passLabel
  }
  const detail = failedCheckDetails(check, 'Check failed')
  return options.isHistorical ? `${detail} (last known)` : detail
}

export default function StatusPageClient() {
  const hasMounted = useHasMounted()
  const [health, setHealth] = useState<HealthResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null)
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
        setError('Health check timed out')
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
      const data = (await response.json()) as HealthResponse
      if (
        !isMountedRef.current ||
        timedOut ||
        controller.signal.aborted ||
        requestId !== latestRequestIdRef.current
      ) {
        return
      }
      setHealth(data)
      setError(null)
      setLastUpdated(new Date())
    } catch (err) {
      if (!isMountedRef.current || requestId !== latestRequestIdRef.current) {
        return
      }
      if (timedOut) {
        setError('Health check timed out')
        return
      }
      if (controller.signal.aborted) {
        return
      }
      setError(err instanceof Error ? err.message : 'Failed to fetch status')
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

  const formatUptime = (seconds: number): string => {
    const days = Math.floor(seconds / 86400)
    const hours = Math.floor((seconds % 86400) / 3600)
    const minutes = Math.floor((seconds % 3600) / 60)
    if (days > 0) return `${days}d ${hours}h ${minutes}m`
    if (hours > 0) return `${hours}h ${minutes}m`
    return `${minutes}m`
  }

  const isRetrying = Boolean(error && loading)
  const isHistorical = Boolean(error && health)

  const getOverallStatusColor = () => {
    if (isRetrying) return 'bg-amber-500'
    if (error) return 'bg-red-500'
    if (!health) return 'bg-slate-500'
    switch (health.status) {
      case 'healthy':
        return 'bg-emerald-500'
      case 'degraded':
        return 'bg-amber-500'
      case 'unhealthy':
        return 'bg-red-500'
      default:
        return 'bg-slate-500'
    }
  }

  const getOverallStatusText = () => {
    if (isRetrying) return 'Reconnecting...'
    if (error) return 'Unable to connect'
    if (!health) return 'Checking...'
    switch (health.status) {
      case 'healthy':
        return 'All Systems Operational'
      case 'degraded':
        return 'Partial Service Disruption'
      case 'unhealthy':
        return 'Service Outage'
      default:
        return 'Unknown'
    }
  }

  const formattedUpdatedTime = lastUpdated
    ? hasMounted
      ? lastUpdated.toLocaleTimeString()
      : '—'
    : null

  return (
    <div className="max-w-4xl mx-auto px-4 py-8 sm:py-12">
      {/* Header */}
      <div className="text-center mb-8">
        <h1 className="text-3xl font-bold text-primary-wh40k mb-2">
          Service Status
        </h1>
        <p className="text-secondary-wh40k">
          Real-time status of Tacticus Analytics services
        </p>
      </div>

      {/* Overall Status */}
      <div className="bg-card/50 border border-(--card-border) rounded-xl p-6 mb-6">
        <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div
              className={`w-4 h-4 rounded-full ${getOverallStatusColor()} animate-pulse shrink-0`}
            />
            <div>
              <h2 className="text-xl font-semibold text-primary-wh40k">
                {getOverallStatusText()}
              </h2>
              {formattedUpdatedTime && (
                <p className="text-sm text-secondary-wh40k flex items-center gap-1">
                  <Clock className="h-3 w-3 shrink-0" />
                  {isHistorical
                    ? `Last confirmed ${formattedUpdatedTime} (historical)`
                    : `Updated ${formattedUpdatedTime}`}
                </p>
              )}
              {error && (
                <p
                  role={isRetrying ? 'status' : 'alert'}
                  className="text-sm text-amber-300 mt-1"
                >
                  {isRetrying
                    ? health
                      ? 'Retrying status check — showing historical results until recovery is confirmed.'
                      : 'Retrying connection...'
                    : health
                      ? 'Connection check failed — showing historical results from the last confirmed report.'
                      : error}
                </p>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              void fetchHealth()
            }}
            disabled={loading}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-(--card-bg) hover:bg-slate-600 text-primary-wh40k text-sm font-medium transition-colors disabled:opacity-50"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>
      </div>

      {/* Service Checks */}
      <div className="mb-6">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
          <h3 className="text-lg font-semibold text-primary-wh40k flex items-center gap-2">
            <Activity className="h-5 w-5" />
            Service Health
          </h3>
          {isHistorical && (
            <span className="text-xs font-medium text-amber-300 bg-amber-500/15 px-2.5 py-1 rounded-full">
              Historical — last confirmed report
            </span>
          )}
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <ServiceCard
            name="Database"
            icon={Database}
            status={health?.checks.database?.status || 'unknown'}
            responseTime={health?.checks.database?.responseTime}
            historical={isHistorical}
            details={getCheckDetails(health?.checks.database, {
              passLabel: 'Connected',
              loading,
              error,
              isHistorical
            })}
          />
          <ServiceCard
            name="Authentication"
            icon={Shield}
            status={health?.checks.auth?.status || 'unknown'}
            responseTime={health?.checks.auth?.responseTime}
            historical={isHistorical}
            details={getCheckDetails(health?.checks.auth, {
              passLabel: 'Operational',
              loading,
              error,
              isHistorical
            })}
          />
          <ServiceCard
            name="Metrics & Token State"
            icon={Calculator}
            status={health?.checks.calculations?.status || 'unknown'}
            responseTime={health?.checks.calculations?.responseTime}
            historical={isHistorical}
            details={getCheckDetails(health?.checks.calculations, {
              passLabel: 'RPC probes available',
              loading,
              error,
              isHistorical
            })}
          />
        </div>
      </div>

      {/* System Info */}
      {health && (
        <div
          className={`bg-card/30 border rounded-lg p-4 ${
            isHistorical
              ? 'border-amber-500/40 opacity-80'
              : 'border-card-border/50'
          }`}
        >
          <h3 className="text-sm font-medium text-primary-wh40k mb-3 flex items-center gap-2">
            <Server className="h-4 w-4" />
            System Information{isHistorical ? ' (Historical)' : ''}
          </h3>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-sm">
            <div>
              <p className="text-secondary-wh40k">Uptime</p>
              <p className="text-primary-wh40k font-medium">
                {health.uptime ? formatUptime(health.uptime) : 'N/A'}
              </p>
            </div>
            <div>
              <p className="text-secondary-wh40k">Memory</p>
              <p className="text-primary-wh40k font-medium">
                {health.memory
                  ? `${health.memory.heapUsed}/${health.memory.heapTotal} MB`
                  : 'N/A'}
              </p>
            </div>
            <div>
              <p className="text-secondary-wh40k">Response</p>
              <p className="text-primary-wh40k font-medium">
                {health.responseTime ? `${health.responseTime}ms` : 'N/A'}
              </p>
            </div>
            <div>
              <p className="text-secondary-wh40k">Environment</p>
              <p className="text-primary-wh40k font-medium">
                {health.environment || 'N/A'}
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Footer */}
      <div className="mt-8 text-center">
        <Link
          href="/"
          className="inline-flex items-center gap-1 text-sm text-blue-400 hover:text-blue-300 transition-colors"
        >
          <ExternalLink className="h-4 w-4" />
          Return to Tacticus Analytics
        </Link>
      </div>
    </div>
  )
}

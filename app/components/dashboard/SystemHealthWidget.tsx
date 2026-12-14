'use client'

import { useState, useEffect } from 'react'
import { Activity, CircleAlert } from 'lucide-react'
import type { UserRole } from '@tacticus/app-core/types'
import { createComponentLogger } from '@/app/lib/logging/client'
const logger = createComponentLogger('components.dashboard.SystemHealthWidget')

const checks = [
  ['database', 'Database'],
  ['auth', 'Sign-in'],
  ['calculations', 'Metrics']
] as const
interface HealthStatus {
  status: 'healthy' | 'degraded' | 'unhealthy'
  checks?: Partial<Record<(typeof checks)[number][0], { status?: unknown }>>
}

function isStatus(value: unknown): value is HealthStatus {
  if (!value || typeof value !== 'object' || !('status' in value)) return false
  return (
    value.status === 'healthy' ||
    value.status === 'degraded' ||
    value.status === 'unhealthy'
  )
}

function describeCheck(status: unknown) {
  if (status === 'pass') return 'Available'
  if (status === 'fail') return 'Unavailable'
  return 'Unknown'
}

export function SystemHealthWidget({ userRole }: { userRole?: UserRole }) {
  const [health, setHealth] = useState<HealthStatus | null>()
  useEffect(() => {
    const controller = new AbortController()
    async function fetchHealth() {
      try {
        // A degraded service may return a useful report with a non-2xx response.
        const response = await fetch('/api/health', {
          signal: controller.signal
        })
        const report: unknown = await response.json()
        if (!controller.signal.aborted)
          setHealth(isStatus(report) ? report : null)
      } catch (err) {
        if (controller.signal.aborted) return
        logger.error({ err }, 'Failed to fetch health status')
        setHealth(null)
      }
    }
    void fetchHealth()
    const interval = setInterval(fetchHealth, 5 * 60 * 1000)
    return () => {
      controller.abort()
      clearInterval(interval)
    }
  }, [])
  if (
    health === undefined ||
    (health?.status === 'healthy' && userRole !== 'leader')
  )
    return null
  const Icon = health?.status === 'healthy' ? Activity : CircleAlert
  return (
    <div
      role="status"
      className="flex flex-wrap items-center gap-x-5 gap-y-2 rounded-xl border border-(--card-border) bg-(--card-bg) px-(--kit-pad) py-2 text-sm text-primary-wh40k"
    >
      <span className="flex items-center gap-2 font-semibold">
        <Icon aria-hidden size={17} className="shrink-0" />
        {health
          ? 'Service status · ' + health.status
          : 'Service status unavailable'}
      </span>
      {health &&
        checks.map(([key, label]) => (
          <span className="text-xs text-secondary-wh40k" key={key}>
            {label}{' '}
            <strong className="font-semibold text-primary-wh40k">
              {describeCheck(health.checks?.[key]?.status)}
            </strong>
          </span>
        ))}
    </div>
  )
}

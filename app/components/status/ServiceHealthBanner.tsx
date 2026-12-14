'use client'

import { useLayoutEffect, useRef, useState } from 'react'
import { RefreshCw, X } from 'lucide-react'
import {
  useServiceHealth,
  type ServiceName
} from '@/app/contexts/ServiceHealthContext'
import { InlineAlert } from '@/app/components/ui/InlineAlert'

type Severity = 'degraded' | 'unavailable'

const DISMISSED_KEY = 'service-health-banner-dismissed'

/** What a user loses when each dependency is unhealthy, in everyday words. */
const AFFECTED_AREA: Record<ServiceName, string> = {
  database: 'saved data',
  auth: 'sign-in',
  calculations: 'metrics and reports',
  docker: 'background updates',
  circuits: 'live game data'
}

const SEVERITY_RANK: Record<Severity, number> = { degraded: 1, unavailable: 2 }

function readDismissed(): Severity | null {
  if (typeof window === 'undefined') return null
  try {
    const value = window.sessionStorage.getItem(DISMISSED_KEY)
    return value === 'degraded' || value === 'unavailable' ? value : null
  } catch {
    return null
  }
}

function writeDismissed(severity: Severity | null) {
  try {
    if (severity) window.sessionStorage.setItem(DISMISSED_KEY, severity)
    else window.sessionStorage.removeItem(DISMISSED_KEY)
  } catch {
    // Storage can be blocked; the banner still hides for this page view.
  }
}

function joinAreas(areas: string[]): string {
  if (areas.length <= 1) return areas.join('')
  return `${areas.slice(0, -1).join(', ')} and ${areas[areas.length - 1]}`
}

/**
 * Compact notice shown while a dependency is degraded or unavailable. It never
 * blocks the page, is announced by role, names the cause in words, can be
 * dismissed for the session (it returns if things get worse), and disappears
 * on its own once health recovers.
 */
export function ServiceHealthBanner() {
  const {
    overall,
    isLoading,
    refresh,
    getDegradedServices,
    getUnavailableServices
  } = useServiceHealth()
  // The first client render is always loading, so reading storage here cannot
  // disagree with the server render.
  const [dismissed, setDismissed] = useState<Severity | null>(readDismissed)
  const bannerRef = useRef<HTMLDivElement>(null)

  if (!isLoading && overall === 'healthy' && dismissed !== null) {
    // Recovery ends the incident, so the next one is announced again.
    setDismissed(null)
    writeDismissed(null)
  }

  const unavailable =
    !isLoading && overall !== 'healthy' ? getUnavailableServices() : []
  const degraded =
    !isLoading && overall !== 'healthy' ? getDegradedServices() : []
  const severity: Severity | null =
    !isLoading &&
    overall !== 'healthy' &&
    unavailable.length + degraded.length > 0
      ? overall === 'unavailable'
        ? 'unavailable'
        : 'degraded'
      : null
  const visible =
    severity !== null &&
    !(dismissed !== null && SEVERITY_RANK[dismissed] >= SEVERITY_RANK[severity])

  useLayoutEffect(() => {
    if (!visible) return
    const el = bannerRef.current
    if (!el) return
    const root = document.documentElement
    const sync = () => {
      const rect = el.getBoundingClientRect()
      const offset =
        rect.height > 0 ? Math.max(0, Math.ceil(rect.bottom)) : el.offsetHeight
      root.style.setProperty('--service-health-banner-offset', `${offset}px`)
    }
    sync()
    const observer =
      typeof ResizeObserver !== 'undefined' ? new ResizeObserver(sync) : null
    observer?.observe(el)
    window.addEventListener('resize', sync)
    window.addEventListener('scroll', sync, { passive: true })
    return () => {
      observer?.disconnect()
      window.removeEventListener('resize', sync)
      window.removeEventListener('scroll', sync)
      root.style.removeProperty('--service-health-banner-offset')
    }
  }, [visible, severity, unavailable.length, degraded.length])

  if (!visible || severity === null) return null

  const areas = joinAreas([
    ...new Set([...unavailable, ...degraded].map((s) => AFFECTED_AREA[s]))
  ])
  const isUnavailable = severity === 'unavailable'
  const onlyLiveData = !isUnavailable && degraded.every((s) => s === 'circuits')
  const title = isUnavailable
    ? 'Some features are unavailable'
    : onlyLiveData
      ? 'Live data is delayed'
      : 'Some data may be delayed'

  const dismiss = () => {
    setDismissed(severity)
    writeDismissed(severity)
  }

  return (
    <div ref={bannerRef} className="px-4 pt-2">
      <InlineAlert
        tone={isUnavailable ? 'danger' : 'warning'}
        role={isUnavailable ? 'alert' : 'status'}
        title={title}
      >
        <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between sm:gap-3">
          <p>
            Affected: {areas}. You can keep using the rest of the app; this
            clears when the service recovers.
          </p>
          <div className="-mb-1 flex shrink-0 items-center sm:-my-2">
            <button
              type="button"
              onClick={() => void refresh()}
              className="inline-flex min-h-11 items-center gap-1 rounded-md px-2 text-xs font-medium text-primary-wh40k underline underline-offset-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--primary)"
            >
              <RefreshCw className="h-3 w-3" aria-hidden="true" />
              Check again
            </button>
            <button
              type="button"
              onClick={dismiss}
              aria-label="Dismiss"
              className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-md text-secondary-wh40k hover:text-primary-wh40k focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--primary)"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      </InlineAlert>
    </div>
  )
}

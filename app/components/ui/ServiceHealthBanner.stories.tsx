import type { Meta, StoryObj } from '@storybook/react-vite'
import { useState } from 'react'
import { ToastProvider } from '@/app/hooks/useToast'
import { ServiceHealthProvider } from '@/app/contexts/ServiceHealthContext'
import { ServiceHealthBanner } from '@/app/components/status/ServiceHealthBanner'

/**
 * Visual qualification fixtures for the service-health notice. The health
 * endpoint is replaced by an in-memory response with invented values.
 */

const meta: Meta = {
  title: 'Status/Service health banner',
  parameters: { layout: 'fullscreen' }
}

export default meta

type Story = StoryObj

const check = (pass: boolean, details: Record<string, unknown> = {}) => ({
  status: pass ? 'pass' : 'fail',
  details
})

function respond(
  checks: Record<string, unknown>,
  status: string
): typeof fetch {
  return () =>
    Promise.resolve(
      new Response(
        JSON.stringify({
          status,
          timestamp: '2026-03-04T12:00:00.000Z',
          checks,
          memory: { heapUsed: 1, heapTotal: 2, rss: 3, unit: 'MB' },
          uptime: 1,
          environment: 'story',
          deployment: 'story',
          responseTime: 5
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )
    )
}

function Fixture({
  checks,
  status
}: {
  checks: Record<string, unknown>
  status: string
}) {
  useState(() => {
    window.fetch = respond(checks, status)
    try {
      window.sessionStorage.removeItem('service-health-banner-dismissed')
    } catch {
      // Storage may be blocked in the viewer.
    }
  })
  return (
    <ToastProvider>
      <ServiceHealthProvider showRecoveryToasts={false} pollingInterval={0}>
        <ServiceHealthBanner />
        <div className="space-y-2 p-4">
          <h1 className="text-xl font-bold">Page content stays reachable</h1>
          <p className="text-sm text-secondary-wh40k">
            The notice sits above the page and never covers it.
          </p>
          <button
            type="button"
            className="min-h-11 rounded-md border border-(--card-border) px-3 text-sm"
          >
            A page control
          </button>
        </div>
      </ServiceHealthProvider>
    </ToastProvider>
  )
}

export const Degraded: Story = {
  render: () => (
    <Fixture
      status="degraded"
      checks={{
        database: check(true),
        auth: check(true),
        circuits: check(false, { open: 1 })
      }}
    />
  )
}

export const Unavailable: Story = {
  render: () => (
    <Fixture
      status="unhealthy"
      checks={{
        database: check(false),
        auth: check(true),
        circuits: check(false, { open: 2 })
      }}
    />
  )
}

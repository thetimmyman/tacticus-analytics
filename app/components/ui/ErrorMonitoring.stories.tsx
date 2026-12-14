import type { Meta, StoryObj } from '@storybook/nextjs-vite'
import { ErrorMonitoringDashboard } from '@/app/(dashboard)/error-monitoring/ErrorMonitoringDashboard'
import MonitorTelemetryStrip from '@/app/(dashboard)/_components/MonitorTelemetryStrip'
import { ExampleShell } from '../../../.storybook/fixtures/ExampleShell'

const meta: Meta = {
  title: 'UI/Error monitoring',
  parameters: { layout: 'fullscreen' }
}
export default meta

function example(mode: 'report' | 'retry' | 'strip'): StoryObj<typeof meta> {
  const sample = {
    api_calls_24h: 13540,
    errors_24h: 83,
    last_poll_at: '2026-10-16T13:28:06.0512+00:00',
    poll_cadence_seconds: 60
  }
  return {
    parameters: {
      nextjs: {
        navigation: {
          pathname: mode === 'strip' ? '/home' : '/error-monitoring',
          query: { season: '112' }
        }
      }
    },
    beforeEach: () => {
      const previous = window.fetch
      let n = 0
      window.fetch = async (input, init) => {
        const { pathname } = new URL(
          input instanceof Request ? input.url : String(input),
          location.origin
        )
        if (pathname === '/api/health/telemetry') {
          if (mode === 'strip') return Response.json(sample)
          const i = n++
          if (mode === 'retry') {
            if (i === 0) return Response.json({}, { status: 503 })
            if (i === 1)
              return Response.json({
                ...sample,
                api_calls_24h: 0,
                errors_24h: 0,
                last_poll_at: null
              })
            if (i === 2) return Response.json({ ...sample, errors_24h: 0 })
            if (i === 3)
              return Response.json({
                ...sample,
                errors_24h: sample.api_calls_24h
              })
            return Response.json({
              ...sample,
              api_calls_24h: 95000034,
              errors_24h: 3
            })
          }
          if (i === 1) return Response.json({}, { status: 503 })
          if (i === 2) return Response.json({}, { status: 403 })
          return Response.json(sample)
        }
        if (pathname.startsWith('/api/')) return Response.json({})
        return previous(input, init)
      }
      return () => {
        window.fetch = previous
      }
    },
    render: () => (
      <ExampleShell role={mode === 'strip' ? 'member' : 'leader'}>
        {mode === 'strip' ? (
          <h1 className="mb-4 text-xl font-semibold">Platform summary</h1>
        ) : (
          <ErrorMonitoringDashboard />
        )}
        <MonitorTelemetryStrip />
      </ExampleShell>
    )
  }
}
export const Report = example('report')
export const Retry = example('retry')
export const Strip = example('strip')

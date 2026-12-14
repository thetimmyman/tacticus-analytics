import type { Meta, StoryObj } from '@storybook/nextjs-vite'
import StatusPageClient from '@/app/(public)/status/StatusPageClient'

function sample(status: 'healthy' | 'degraded' | 'unhealthy', n: number) {
  const outage = status === 'unhealthy'
  const partial = status === 'degraded'
  return {
    status,
    timestamp: new Date(Date.UTC(2026, 1, 2, 13, 0, 30 * n)).toISOString(),
    responseTime: outage ? 1400 : partial ? 341 : 88,
    checks: {
      database: {
        status: outage ? 'fail' : 'pass',
        responseTime: outage ? 1082 : 12,
        details: {}
      },
      auth: { status: 'pass', responseTime: 0, details: {} },
      calculations: {
        status: partial ? 'fail' : 'pass',
        responseTime: partial ? 306 : 47,
        details: partial ? { failedProbe: 'season_totals' } : {}
      },
      writeQueue: { status: outage ? 'fail' : 'pass', details: {} }
    }
  }
}

const meta: Meta = {
  title: 'UI/Service status',
  parameters: {
    layout: 'fullscreen',
    nextjs: { navigation: { pathname: '/status' } }
  },
  beforeEach: () => {
    const original = window.fetch
    let updates = 0
    const scene = new URLSearchParams(window.location.search)
      .get('id')
      ?.split('--')[1]
    window.fetch = async (input, init) => {
      const url = new URL(
        input instanceof Request ? input.url : String(input),
        location.origin
      )
      if (url.pathname === '/api/health') {
        const n = updates
        await new Promise((resolve) =>
          setTimeout(resolve, scene === 'waiting' ? 12000 : n === 2 ? 1400 : 60)
        )
        if (init?.signal?.aborted)
          throw new DOMException('Aborted', 'AbortError')
        updates++
        if (scene === 'offline' || (scene === 'recovery' && n === 1))
          return Response.json({}, { status: 503 })
        if (scene === 'partial') return Response.json(sample('degraded', n))
        if (scene === 'outage') return Response.json(sample('unhealthy', n))
        return Response.json(sample(n === 2 ? 'degraded' : 'healthy', n))
      }
      if (url.pathname.startsWith('/api/')) return Response.json({})
      return original(input, init)
    }
    return () => {
      window.fetch = original
    }
  }
}
export default meta
type Story = StoryObj<typeof meta>
function frame() {
  return (
    <main id="main-content">
      <StatusPageClient />
    </main>
  )
}
export const Recovery: Story = { render: frame }
export const Partial: Story = { render: frame }
export const Outage: Story = { render: frame }
export const Offline: Story = { render: frame }
export const Waiting: Story = { render: frame }

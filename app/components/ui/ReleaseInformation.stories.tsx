import type { Meta, StoryObj } from '@storybook/nextjs-vite'
import { ExampleShell } from '../../../.storybook/fixtures/ExampleShell'
import { DeploymentManager } from '@/app/(dashboard)/admin/deployments/DeploymentManager'

const meta: Meta = {
  title: 'UI/Release information',
  parameters: {
    layout: 'fullscreen',
    nextjs: { navigation: { pathname: '/admin/deployments' } }
  }
}
export default meta
type Story = StoryObj<typeof meta>

function example(
  mode:
    | 'summary'
    | 'partial'
    | 'missing'
    | 'unsupported'
    | 'recover'
    | 'revoked'
    | 'stale'
): Story {
  return {
    beforeEach: () => {
      const original = window.fetch
      let reads = 0
      window.fetch = async (input, init) => {
        const path = new URL(
          input instanceof Request ? input.url : String(input),
          location.origin
        ).pathname
        if (path === '/api/admin/deployments') {
          reads++
          if (init?.method !== 'GET') return Response.json({}, { status: 405 })
          if (mode === 'unsupported') return Response.json({}, { status: 400 })
          if (mode === 'revoked' && reads > 1)
            return Response.json({}, { status: 403 })
          if (
            (mode === 'recover' && reads === 1) ||
            (mode === 'stale' && reads === 2)
          )
            return Response.json({}, { status: 503 })
          const current =
            mode === 'missing'
              ? { version: 'unknown', buildNumber: 0, lastUpdated: '' }
              : mode === 'partial'
                ? {
                    version:
                      'example-version-with-a-long-label-and-no-build-number'
                  }
                : {
                    version: reads > 1 ? '1.2.4' : '1.2.3',
                    buildNumber: 42,
                    lastUpdated: '2026-05-01'
                  }
          return Response.json({
            current,
            timestamp: '2026-05-02T14:12:00Z',
            managementAvailable: false,
            services: [],
            selfHosted: true
          })
        }
        if (path.startsWith('/api/')) return Response.json({})
        return original(input, init)
      }
      return () => {
        window.fetch = original
      }
    },
    render: () => (
      <ExampleShell role="leader" appAdmin>
        <DeploymentManager />
      </ExampleShell>
    )
  }
}
export const Summary = example('summary')
export const Partial = example('partial')
export const Missing = example('missing')
export const Unsupported = example('unsupported')
export const Recover = example('recover')
export const Revoked = example('revoked')
export const Stale = example('stale')

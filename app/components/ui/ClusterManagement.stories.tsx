import type { Meta, StoryObj } from '@storybook/nextjs-vite'
import { ExampleShell } from '../../../.storybook/fixtures/ExampleShell'
import {
  managementReads,
  managementStory
} from '../../../.storybook/fixtures/cluster-management'
import { ToastProvider } from '@/app/hooks/useToast'
import ClusterManagement from '@/app/(dashboard)/leaderboards/components/ClusterManagement'

const meta: Meta = {
  title: 'UI/Cluster Management',
  parameters: {
    layout: 'fullscreen',
    nextjs: { navigation: { pathname: '/guild-ops/cluster-management' } }
  },
  beforeEach: () => {
    const original = window.fetch
    const read = managementReads(managementStory())
    window.fetch = async (input, init) => {
      const url = new URL(
        input instanceof Request ? input.url : String(input),
        location.origin
      )
      if (url.pathname.startsWith('/api/')) {
        const method =
          init?.method ?? (input instanceof Request ? input.method : 'GET')
        if (method !== 'GET')
          return Response.json(
            { success: false, error: 'Changes disabled in preview' },
            { status: 405 }
          )
        return read(url)
      }
      return original(input, init)
    }
    return () => {
      window.fetch = original
    }
  },
  render: () => (
    <ExampleShell role="leader">
      <ToastProvider>
        <ClusterManagement
          userGuildCode="EXAMPLE"
          userRole="leader"
          clusterCode="EX"
          showProactiveTokenManagement
        />
      </ToastProvider>
    </ExampleShell>
  )
}
export default meta
type Story = StoryObj<typeof meta>
export const Leader: Story = {}
export const Empty: Story = {}
export const Retry: Story = {}
export const IdentityError: Story = {}
export const DiscordError: Story = {}

export const WebhooksError: Story = {}

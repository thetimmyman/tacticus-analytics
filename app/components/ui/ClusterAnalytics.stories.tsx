import type { Meta, StoryObj } from '@storybook/nextjs-vite'
import { ExampleShell } from '../../../.storybook/fixtures/ExampleShell'
import { startClusterStory } from '../../../.storybook/fixtures/cluster-analytics'
import LeaderAnalytics from '@/app/(dashboard)/leaderboards/components/LeaderAnalytics'

const meta: Meta = {
  title: 'UI/Cluster Analytics',
  parameters: {
    layout: 'fullscreen',
    nextjs: { navigation: { pathname: '/guild-ops/cluster-analytics' } }
  },
  beforeEach: startClusterStory,
  render: () => (
    <ExampleShell role="leader">
      <LeaderAnalytics season="112" />
    </ExampleShell>
  )
}
export default meta
type Story = StoryObj<typeof meta>
export const Leader: Story = {}
export const Single: Story = {}
export const Partial: Story = {}
export const Empty: Story = {}
export const Retry: Story = {}
export const MatrixRetry: Story = {}

import type { Meta, StoryObj } from '@storybook/nextjs-vite'
import { ExampleShell } from '../../../.storybook/fixtures/ExampleShell'
import ClusterStatsClient from '@/app/(dashboard)/leaderboards/ClusterStatsClient'
import { RadixTooltipProvider } from '@tacticus/ui-kit/radix-tooltip'

const meta: Meta = {
  title: 'UI/Season standings',
  parameters: {
    layout: 'fullscreen',
    nextjs: {
      navigation: { pathname: '/leaderboards', query: { season: '112' } }
    }
  },
  render: (_, context) => (
    <ExampleShell role={context.id.endsWith('--member') ? 'member' : 'officer'}>
      <RadixTooltipProvider>
        <ClusterStatsClient
          latestSeason="112"
          profile={{ guild_code: 'EXAMPLE' }}
        />
      </RadixTooltipProvider>
    </ExampleShell>
  )
}
export default meta
type Story = StoryObj<typeof meta>
export const Standings: Story = {}
export const Member: Story = {}
export const Partial: Story = {}
export const Unavailable: Story = {}
export const Empty: Story = {}
export const BossFailure: Story = {}
export const NoGuild: Story = {}

export const Uncategorized: Story = {}

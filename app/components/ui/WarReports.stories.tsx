import type { Meta, StoryObj } from '@storybook/nextjs-vite'
import { ExampleShell } from '../../../.storybook/fixtures/ExampleShell'
import { resetWarRequests } from '../../../.storybook/fixtures/war-reports'
import WarReportsOverview from '@/app/(dashboard)/wars/_components/WarReportsOverview'
import { WarsFAQ } from '@/app/(dashboard)/wars/_components/WarsFAQ'

const meta: Meta = {
  title: 'UI/War Reports',
  parameters: {
    layout: 'fullscreen',
    nextjs: { navigation: { pathname: '/wars', query: { season: '112' } } }
  },
  beforeEach: () => {
    resetWarRequests()
  },
  render: () => (
    <ExampleShell role="member">
      <div className="space-y-6">
        <WarReportsOverview guildCode="EXAMPLE" />
        <WarsFAQ />
      </div>
    </ExampleShell>
  )
}
export default meta
type Story = StoryObj<typeof meta>
export const Active: Story = {}
export const Preparation: Story = {}
export const Pending: Story = {}
export const Between: Story = {}
export const Empty: Story = {}
export const Retry: Story = {}
export const RefreshError: Story = {}
export const Incomplete: Story = {}
export const LongName: Story = {}

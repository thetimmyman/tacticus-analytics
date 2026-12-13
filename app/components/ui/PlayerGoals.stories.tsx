import type { Meta, StoryObj } from '@storybook/nextjs-vite'
import GoalsClient from '@/app/(dashboard)/goals/GoalsClient'
import { ExampleShell } from '../../../.storybook/fixtures/ExampleShell'
import { goalOwner, seedGoals } from '../../../.storybook/fixtures/goals'

const meta: Meta = {
  title: 'Goals/Player goals',
  parameters: {
    layout: 'fullscreen',
    nextjs: { navigation: { pathname: '/goals' } }
  },
  beforeEach: seedGoals,
  render: () => (
    <ExampleShell role="member">
      <GoalsClient userId={goalOwner} />
    </ExampleShell>
  )
}
export default meta
type Story = StoryObj<typeof meta>
export const Checklist: Story = {}
export const Empty: Story = {}
export const Complete: Story = {}
export const Long: Story = {}
export const Undated: Story = {}
export const AtLimit: Story = {}
export const Populated: Story = {}
export const UnreadableData: Story = {}

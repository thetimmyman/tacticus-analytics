import { RadixTooltipProvider } from '@tacticus/ui-kit/radix-tooltip'
import type { Meta, StoryObj } from '@storybook/nextjs-vite'
import MapsClient from '@/app/(dashboard)/wars/maps/MapsClient'
import { ExampleShell } from '../../../.storybook/fixtures/ExampleShell'
import {
  mapScene,
  mapRead,
  resetMapExample
} from '../../../.storybook/fixtures/war-maps'
const meta: Meta = {
  title: 'UI/War Maps',
  parameters: {
    layout: 'fullscreen',
    nextjs: { navigation: { pathname: '/wars/maps', query: { season: '112' } } }
  },
  beforeEach: () => {
    resetMapExample()
    const original = window.fetch
    window.fetch = async (input, init) => {
      const url = new URL(
        input instanceof Request ? input.url : String(input),
        location.origin
      )
      return url.pathname.startsWith('/api/')
        ? mapRead(url)
        : original(input, init)
    }
    return () => {
      window.fetch = original
    }
  },
  render: () => {
    const role = mapScene() === 'member' ? 'member' : 'officer'
    return (
      <ExampleShell role={role}>
        <RadixTooltipProvider>
          <MapsClient
            openPlanner={mapScene() === 'open-planner'}
            guildCode={mapScene() === 'unguilded' ? '' : 'EXAMPLE'}
            userRole={role}
          />
        </RadixTooltipProvider>
      </ExampleShell>
    )
  }
}
export default meta
type Story = StoryObj<typeof meta>
export const Active: Story = {}
export const OpenPlanner: Story = {}
export const Recent: Story = {}
export const Member: Story = {}
export const Empty: Story = {}
export const Retry: Story = {}
export const Pending: Story = {}
export const Ambiguous: Story = {}
export const Unguilded: Story = {}

export const SaveError: Story = {}
export const Concurrent: Story = {}
export const Partial: Story = {}
export const PlanError: Story = {}
export const PlanPending: Story = {}
export const LayoutError: Story = {}

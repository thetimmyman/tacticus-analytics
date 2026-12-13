import type { Meta, StoryObj } from '@storybook/nextjs-vite'
import { RadixTooltipProvider } from '@tacticus/ui-kit/radix-tooltip'
import MyWarClient from '@/app/(dashboard)/wars/my-war/MyWarClient'
import { WarsFAQ } from '@/app/(dashboard)/wars/_components/WarsFAQ'
import { ExampleShell } from '../../../.storybook/fixtures/ExampleShell'
import { myWarReads } from '../../../.storybook/fixtures/my-war'

const meta: Meta = {
  title: 'Wars/My War',
  parameters: {
    layout: 'fullscreen',
    nextjs: {
      navigation: { pathname: '/wars/my-war', query: { season: '112' } }
    }
  },
  beforeEach: ({ id }) => {
    const original = window.fetch
    const read = myWarReads(id.slice('wars-my-war--'.length))
    window.fetch = async (input, init) => {
      const url = new URL(
        input instanceof Request ? input.url : String(input),
        location.origin
      )
      if (url.pathname.startsWith('/api/')) {
        const method =
          init?.method ?? (input instanceof Request ? input.method : 'GET')
        if (method !== 'GET') return new Response(null, { status: 405 })
        return read(url)
      }
      return original(input, init)
    }
    return () => {
      window.fetch = original
    }
  },
  render: () => (
    <ExampleShell role="member">
      <RadixTooltipProvider>
        <div className="min-w-0 space-y-(--kit-gap)">
          <MyWarClient />
          <WarsFAQ />
        </div>
      </RadixTooltipProvider>
    </ExampleShell>
  )
}
export default meta
type Story = StoryObj<typeof meta>
export const Populated: Story = {}
export const Empty: Story = {}
export const Unavailable: Story = {}
export const NotLinked: Story = {}
export const Loading: Story = {}
export const Retry: Story = {}
export const Partial: Story = {}
export const Stalled: Story = {}
export const Legacy: Story = {}
export const LongName: Story = {}

export const Delayed: Story = {}

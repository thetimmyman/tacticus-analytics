import { RadixTooltipProvider } from '@tacticus/ui-kit/radix-tooltip'
import type { Meta, StoryObj } from '@storybook/nextjs-vite'
import WarAnalytics from '@/app/(dashboard)/wars/_components/WarAnalytics'
import { WarsFAQ } from '@/app/(dashboard)/wars/_components/WarsFAQ'
import { ToastProvider } from '@/app/hooks/useToast'
import { ExampleShell } from '../../../.storybook/fixtures/ExampleShell'
import {
  metricsScene,
  metricsReads
} from '../../../.storybook/fixtures/war-metrics'

const meta: Meta = {
  title: 'UI/War Metrics',
  parameters: {
    layout: 'fullscreen',
    nextjs: {
      navigation: { pathname: '/wars/metrics', query: { season: '112' } }
    }
  },
  beforeEach: () => {
    const original = window.fetch
    const read = metricsReads(metricsScene())
    window.fetch = async (input, init) => {
      const url = new URL(
        input instanceof Request ? input.url : String(input),
        location.origin
      )
      if (url.pathname.startsWith('/api/')) {
        const method =
          init?.method ?? (input instanceof Request ? input.method : 'GET')
        return read(
          url,
          method,
          typeof init?.body === 'string' ? JSON.parse(init.body) : {}
        )
      }
      return original(input, init)
    }
    return () => {
      window.fetch = original
    }
  },
  render: () => (
    <ExampleShell role="member">
      <ToastProvider>
        <RadixTooltipProvider>
          <div className="min-w-0 space-y-(--kit-gap)">
            <WarAnalytics guildCode="EXAMPLE" />
            <WarsFAQ />
          </div>
        </RadixTooltipProvider>
      </ToastProvider>
    </ExampleShell>
  )
}
export default meta
type Story = StoryObj<typeof meta>
export const Recent: Story = {}
export const Error: Story = {}
export const Retry: Story = {}
export const Empty: Story = {}
export const Legacy: Story = {}
export const LongName: Story = {}
export const LongHistory: Story = {}
export const Loading: Story = {}
export const RankingError: Story = {}

export const ZonesError: Story = {}

import type { Meta, StoryObj } from '@storybook/nextjs-vite'
import TokenUsage from '@/app/components/TokenUsage'
import { ExampleShell } from '../../../.storybook/fixtures/ExampleShell'
import { usageRead } from '../../../.storybook/fixtures/token-usage'

const meta: Meta = {
  title: 'UI/Token Usage',
  parameters: {
    layout: 'fullscreen',
    nextjs: { navigation: { pathname: '/token-usage' } }
  },
  beforeEach: () => {
    const original = window.fetch
    window.fetch = async (input, init) => {
      const url = new URL(
        input instanceof Request ? input.url : String(input),
        location.origin
      )
      if (url.pathname.startsWith('/api/')) {
        if (
          (init?.method ??
            (input instanceof Request ? input.method : 'GET')) !== 'GET'
        )
          return new Response(null, { status: 405 })
        return usageRead(url)
      }
      return original(input, init)
    }
    return () => {
      window.fetch = original
    }
  },
  render: (_, context) => (
    <ExampleShell role="officer">
      <TokenUsage
        selectedGuild="EXAMPLE"
        selectedSeason="112"
        showForecast={!context.id.endsWith('--usage-only')}
      />
    </ExampleShell>
  )
}
export default meta
type Story = StoryObj<typeof meta>
export const Officer: Story = {}
export const UsageOnly: Story = {}
export const Empty: Story = {}
export const NoHistory: Story = {}
export const NoAvailability: Story = {}
export const Unavailable: Story = {}
export const NoForecast: Story = {}

export const Pace: Story = {}
export const Closed: Story = {}
export const GuildOnly: Story = {}

export const NeedsReplacement: Story = {}

import type { Meta, StoryObj } from '@storybook/nextjs-vite'
import PlayerPerformanceContainer from '@/app/components/performance/PlayerPerformanceContainer'
import { ExampleShell } from '../../../.storybook/fixtures/ExampleShell'
import { performanceRead } from '../../../.storybook/fixtures/performance'

const meta: Meta = {
  title: 'UI/Member Performance',
  parameters: {
    layout: 'fullscreen',
    nextjs: { navigation: { pathname: '/player-performance' } }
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
        return performanceRead(url)
      }
      return original(input, init)
    }
    return () => {
      window.fetch = original
    }
  },
  render: (_, context) => {
    const role = context.id.endsWith('--member') ? 'member' : 'officer'
    return (
      <ExampleShell role={role}>
        <PlayerPerformanceContainer
          selectedGuild="EXAMPLE"
          userGuild="EXAMPLE"
          selectedSeason="112"
          userRole={role}
          canManageTargets={role === 'officer'}
        />
      </ExampleShell>
    )
  }
}
export default meta
type Story = StoryObj<typeof meta>
export const Officer: Story = {}
export const Member: Story = {}
export const Empty: Story = {}
export const Unavailable: Story = {}
export const HistoryGap: Story = {}
export const Estimated: Story = {}
export const TargetError: Story = {}

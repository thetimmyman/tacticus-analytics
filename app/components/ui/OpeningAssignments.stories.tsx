import type { Meta, StoryObj } from '@storybook/nextjs-vite'
import { ExampleShell } from '../../../.storybook/fixtures/ExampleShell'
import { openingApi } from '../../../.storybook/fixtures/season-opening'
import { BossAssignmentsHeader } from '@/app/(dashboard)/boss-assignments/components/BossAssignmentsHeader'
import SeasonStartBoardPanel from '@/app/(dashboard)/boss-assignments/season-start/SeasonStartBoardPanel'
const meta: Meta = {
  title: 'UI/Opening Assignments',
  parameters: {
    layout: 'fullscreen',
    nextjs: { navigation: { pathname: '/boss-assignments/season-start' } }
  },
  beforeEach: ({ id }) => {
    const original = window.fetch
    const respond = openingApi(id.split('--').at(-1) ?? 'officer')
    window.fetch = async (input, init) => {
      const url = new URL(
        input instanceof Request ? input.url : String(input),
        location.origin
      )
      const method =
        init?.method ?? (input instanceof Request ? input.method : 'GET')
      if (url.pathname.startsWith('/api/')) return respond(url, method, init)
      if (method !== 'GET') return new Response(null, { status: 405 })
      return original(input, init)
    }
    return () => {
      window.fetch = original
    }
  },
  render: (_, { id }) => {
    const member = /--(observer|member|claimed)$/.test(id)
    return (
      <ExampleShell role={member ? 'member' : 'officer'}>
        <div className="min-w-0 space-y-(--kit-gap)">
          <BossAssignmentsHeader hasSeasonAccess={!member} hasSeasonStart />
          <SeasonStartBoardPanel guildCode="EXAMPLE" />
        </div>
      </ExampleShell>
    )
  }
}
export default meta
type Story = StoryObj<typeof meta>
export const Officer: Story = {}
export const Member: Story = {}
export const Claimed: Story = {}
export const Observer: Story = {}
export const Full: Story = {}
export const Empty: Story = {}
export const Race: Story = {}
export const Blocked: Story = {}
export const Stale: Story = {}
export const Failed: Story = {}

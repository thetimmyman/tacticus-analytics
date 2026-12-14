import type { Meta, StoryObj } from '@storybook/nextjs-vite'
import { GuildTeamsClient } from '@/app/(dashboard)/guild-teams/GuildTeamsClient'
import { ExampleShell } from '../../../.storybook/fixtures/ExampleShell'
import {
  teamCatalog,
  trackerRead
} from '../../../.storybook/fixtures/guild-teams'

const meta: Meta = {
  title: 'UI/Guild Meta Tracker',
  parameters: {
    layout: 'fullscreen',
    nextjs: { navigation: { pathname: '/guild-teams' } }
  },
  beforeEach: () => {
    const original = window.fetch
    window.fetch = async (input, init) => {
      const url = new URL(
        input instanceof Request ? input.url : String(input),
        location.origin
      )
      if (url.pathname.startsWith('/api/')) {
        const method =
          init?.method ?? (input instanceof Request ? input.method : 'GET')
        if (method !== 'GET') return new Response(null, { status: 405 })
        return trackerRead(url.pathname)
      }
      return original(input, init)
    }
    return () => {
      window.fetch = original
    }
  },
  render: (_, context) => {
    const local = context.id.endsWith('--local')
    return (
      <ExampleShell role={local ? 'member' : 'officer'}>
        <GuildTeamsClient
          guildCode="EXAMPLE"
          heroMappings={teamCatalog}
          pageTitle="Guild Meta Tracker"
          desktopMode={local}
        />
      </ExampleShell>
    )
  }
}
export default meta
type Story = StoryObj<typeof meta>
export const Officer: Story = {}
export const Local: Story = {}
export const Empty: Story = {}
export const Interrupted: Story = {}

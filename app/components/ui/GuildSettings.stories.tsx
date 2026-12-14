import type { Meta, StoryObj } from '@storybook/nextjs-vite'
import GuildSettingsClient from '@/app/(dashboard)/guild-management/settings/GuildSettingsClient'
import { ExampleShell } from '../../../.storybook/fixtures/ExampleShell'
import {
  exampleSettings,
  settingsRead
} from '../../../.storybook/fixtures/guild-settings'
const meta: Meta = {
  title: 'UI/Guild Settings',
  parameters: {
    layout: 'fullscreen',
    nextjs: { navigation: { pathname: '/guild-settings' } }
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
        return settingsRead(url)
      }
      return original(input, init)
    }
    return () => {
      window.fetch = original
    }
  },
  render: (_, { id }) => {
    const role = id.endsWith('--officer') ? 'officer' : 'leader'
    return (
      <ExampleShell role={role}>
        <GuildSettingsClient
          initialConfig={exampleSettings()}
          userRole={role}
          fromThemeEditor={id.endsWith('--theme-bookmark')}
          currentUserDisplayName="Example Atlas"
          proactiveTokenManagementEnabled
        />
      </ExampleShell>
    )
  }
}
export default meta
type Story = StoryObj<typeof meta>
export const Leader: Story = {}
export const Officer: Story = {}
export const NewGuild: Story = {}
export const Unlinked: Story = {}
export const Failed: Story = {}
export const SaveError: Story = {}

export const ThemeBookmark: Story = {}

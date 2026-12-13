import type { Meta, StoryObj } from '@storybook/nextjs-vite'
import { ExampleShell } from '../../../.storybook/fixtures/ExampleShell'
import { GuildConnection } from '@/app/(dashboard)/api-keys/GuildConnection'
import { GuildSyncStoppedBanner } from '@/app/components/alerts/GuildSyncStoppedBanner'
import { GuildConnectionUnavailable } from '@/app/(dashboard)/api-keys/ApiKeyManagementClient'
import type { GuildConfig } from '@/app/(dashboard)/api-keys/connection'

const meta: Meta = {
  title: 'UI/Guild Connection',
  parameters: {
    layout: 'fullscreen',
    nextjs: { navigation: { pathname: '/api-keys' } }
  },
  beforeEach: () => {
    const original = window.fetch
    let attempts = 0
    window.fetch = async (input, init) => {
      const { pathname } = new URL(
        input instanceof Request ? input.url : String(input),
        location.origin
      )
      if (
        pathname === '/api/guild/update-api-key' ||
        pathname === '/api/guild/replace-api-key'
      ) {
        const scene = new URLSearchParams(window.location.search)
          .get('id')
          ?.split('--')[1]
        const remove =
          typeof init?.body === 'string' &&
          JSON.parse(init.body).remove === true
        if (remove) return Response.json({ success: true, removed: true })
        if (scene === 'retry' && !attempts++)
          return Response.json(
            { error: 'API key belongs to a different guild' },
            { status: 400 }
          )
        if (scene === 'retry')
          await new Promise((resolve) => setTimeout(resolve, 1000))
        return Response.json({
          success: true,
          verified_at: new Date().toISOString(),
          details: {
            validated: true,
            syncTriggered:
              pathname === '/api/guild/update-api-key' && scene !== 'retry'
          }
        })
      }
      if (pathname.startsWith('/api/')) return Response.json({})
      return original(input, init)
    }
    return () => {
      window.fetch = original
    }
  }
}
export default meta
type Story = StoryObj<typeof meta>

const connected: GuildConfig = {
  id: 1,
  guild_code: 'EXAMPLE',
  display_name: 'Example Vanguard',
  has_api_key: true,
  enabled: true,
  api_key_is_valid: true,
  api_key_last_validated: '2026-09-04T11:38:00Z',
  auto_sync_enabled: true,
  last_successful_sync: '2026-10-07T10:13:00Z'
}
function Example({
  member = false,
  config
}: {
  member?: boolean
  config?: Partial<GuildConfig>
}) {
  return (
    <ExampleShell role={member ? 'member' : 'officer'}>
      <GuildConnection
        initialConfig={{ ...connected, ...config }}
        canRemove={!member}
      />
    </ExampleShell>
  )
}
export const Officer: Story = { render: () => <Example /> }
export const Member: Story = {
  render: () => (
    <Example
      member
      config={{
        has_api_key: null,
        api_key_is_valid: null,
        api_key_last_validated: null,
        enabled: null,
        auto_sync_enabled: null,
        last_successful_sync: null
      }}
    />
  )
}
export const Fresh: Story = {
  render: () => (
    <Example
      config={{
        has_api_key: false,
        auto_sync_enabled: false,
        last_successful_sync: null,
        api_key_is_valid: null,
        api_key_last_validated: null
      }}
    />
  )
}
export const Retry: Story = {
  render: () => (
    <Example
      config={{
        enabled: false,
        auto_sync_enabled: false,
        api_key_is_valid: false,
        display_name: 'Example Guild with an unusually long display name'
      }}
    />
  )
}
export const Unavailable: Story = {
  render: () => (
    <ExampleShell role="member">
      <GuildConnectionUnavailable />
    </ExampleShell>
  )
}

function SyncWarning({ leader = false }: { leader?: boolean }) {
  return (
    <ExampleShell role={leader ? 'officer' : 'member'}>
      <h1 className="text-xl font-bold text-primary-wh40k">Guild updates</h1>
      <GuildSyncStoppedBanner
        incident={{
          incidentId: 'example-incident',
          reason: leader ? 'invalid_key' : 'stale',
          guildCode: 'EXAMPLE',
          guildDisplayName: 'Example Guild with an unusually long display name',
          keyOwnerDisplayName: leader ? 'Example Officer' : null,
          lastSuccessfulSyncAt: '2026-10-07T10:13:00Z',
          viewerIsLeadership: leader
        }}
      />
    </ExampleShell>
  )
}
export const MemberNotice: Story = {
  parameters: { nextjs: { navigation: { pathname: '/dashboard' } } },
  render: () => <SyncWarning />
}
export const OfficerNotice: Story = {
  parameters: { nextjs: { navigation: { pathname: '/dashboard' } } },
  render: () => <SyncWarning leader />
}

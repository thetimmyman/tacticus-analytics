import type { Meta, StoryObj } from '@storybook/nextjs-vite'
import { AdminDashboard } from '@/app/(dashboard)/admin/feature-releases/AdminDashboard'
import { ExampleShell } from '../../../.storybook/fixtures/ExampleShell'

const meta: Meta = {
  title: 'UI/Admin users',
  parameters: {
    layout: 'fullscreen',
    nextjs: {
      navigation: {
        pathname: '/admin/feature-releases',
        query: { season: '112' }
      }
    }
  }
}
export default meta
type Story = StoryObj<typeof meta>

const guilds = [
  { guild_code: 'SAMPLE', guild_name: 'Amber Watch' },
  { guild_code: 'SYNTHETIC-B', guild_name: 'Quartz Survey Team' },
  { guild_code: 'DEMO', guild_name: 'Northern Relay' }
]
const names = [
  'Amber Relay',
  'Arc Light',
  'Beacon',
  'Bridge',
  'Cinder',
  'Dawn',
  'Delta',
  'Echo',
  'Ember',
  'Fern',
  'Flare',
  'Gate',
  'Signal Lantern',
  'Ion',
  'Junction',
  'Kite',
  'Ledge',
  'Mist',
  'North',
  'Orbit',
  'Pine',
  'Quartz',
  'Reef',
  'Shore',
  'Slate',
  'Tower',
  'Wind'
]

function sampleAccounts() {
  return names.map((name, i) => ({
    id: i + 1,
    user_id: i === 2 ? null : 'sample-' + (i + 1),
    display_name: name,
    guild_code: guilds[i % 3]!.guild_code,
    role: i === 0 ? 'leader' : i % 5 === 1 ? 'officer' : 'member',
    email:
      i === 2 ? null : name.replaceAll(' ', '-').toLowerCase() + '@example.com',
    discord_username: i % 5 === 0 ? 'sample-' + (i + 1) : null,
    is_self: i === 0,
    is_app_admin: i === 0,
    is_alpha_tester: i === 3,
    is_beta_tester: i === 5,
    source: 'player_mapping'
  }))
}

function example(mode: 'directory' | 'recover' | 'partial' | 'unknown'): Story {
  return {
    beforeEach: () => {
      const href = location.href
      history.replaceState(history.state, '', '#users')
      const original = window.fetch
      let users = sampleAccounts()
      let searches = 0,
        options = 0
      window.fetch = async (input, init) => {
        const { pathname: path, searchParams: params } = new URL(
          input instanceof Request ? input.url : String(input),
          location.origin
        )
        if (path === '/api/admin/users/guilds') {
          if (mode === 'recover' && options++ === 0)
            return Response.json({}, { status: 503 })
          return Response.json({ guilds })
        }
        if (path === '/api/admin/users/search') {
          if (mode === 'recover' && searches++ === 0)
            return Response.json({}, { status: 503 })
          const term = params.get('q')?.toLowerCase() || ''
          const offset = Number(params.get('offset'))
          const size = Number(params.get('limit') || 25)
          const list = users.filter(
            (user) =>
              (!params.get('guild_code') ||
                user.guild_code === params.get('guild_code')) &&
              (!params.get('role') || params.get('role') === user.role) &&
              (!params.get('has_account') ||
                String(!!user.user_id) === params.get('has_account')) &&
              user.display_name.toLowerCase().includes(term)
          )
          if (!list.length && term.includes('@'))
            return Response.json({
              matchedBy: 'email',
              total: 1,
              users: [
                {
                  ...users[1],
                  display_name:
                    'VerifyingAnExceptionallyLongUnbrokenAccountName',
                  id: null,
                  email: 'pending.contact.with.a.long.name@example.com',
                  role: null,
                  guild_code: null,
                  source: 'auth_only'
                }
              ]
            })
          return Response.json({
            users: list.slice(offset, offset + size),
            total: list.length
          })
        }
        if (path === '/api/admin/users/bulk' && init?.method === 'POST') {
          performance.mark('directory-example:bulk')
          if (mode === 'unknown') return Response.json({}, { status: 503 })
          const body = JSON.parse(String(init.body))
          const ids: string[] = body.user_ids
          const key =
            body.role_type === 'admin' ? 'is_app_admin' : 'is_' + body.role_type
          const applied = mode === 'partial' ? ids.slice(0, 1) : ids
          users = users.map((user) =>
            user.user_id && applied.includes(user.user_id)
              ? { ...user, [key]: body.action === 'add' }
              : user
          )
          return Response.json({
            success: applied.length === ids.length,
            successCount: applied.length,
            errorCount: ids.length - applied.length,
            totalProcessed: ids.length
          })
        }
        if (path.startsWith('/api/')) return Response.json({})
        return original(input, init)
      }
      return () => {
        window.fetch = original
        performance.clearMarks('directory-example:bulk')
        history.replaceState(history.state, '', href)
      }
    },
    render: () => (
      <ExampleShell role="leader" appAdmin>
        <AdminDashboard />
      </ExampleShell>
    )
  }
}
export const Directory = example('directory')
export const Recover = example('recover')
export const Partial = example('partial')
export const Unknown = example('unknown')

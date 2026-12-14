import type { Meta, StoryObj } from '@storybook/nextjs-vite'
import { AdminDashboard } from '@/app/(dashboard)/admin/feature-releases/AdminDashboard'
import { ExampleShell } from '../../../.storybook/fixtures/ExampleShell'

const meta: Meta = {
  title: 'UI/Admin invites',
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

import type {
  GuildMember,
  InviteCode
} from '@/app/(dashboard)/admin/feature-releases/admin-invites'

const guilds = [
  {
    guild_name: 'Signal Company',
    guild_code: 'SAMPLE',
    member_count: 12,
    accounts_count: 3,
    cluster_code: null
  },
  {
    guild_name: 'Relay Team',
    guild_code: 'EXAMPLE',
    member_count: 6,
    accounts_count: 0,
    cluster_code: null
  },
  {
    guild_name:
      'Example guild with a very long display name for a narrow phone',
    guild_code: 'LONG',
    member_count: null,
    accounts_count: null,
    cluster_code: null
  },
  {
    guild_name: 'Empty Chapter',
    guild_code: 'NONE',
    member_count: 0,
    accounts_count: 0,
    cluster_code: null
  }
]
const members: GuildMember[] = Array.from({ length: 12 }, (_, i) => ({
  player_id: 'example-' + (i + 1),
  display_name:
    [
      'Aurora',
      'Pilot',
      'Pilot',
      'Relay',
      'Watch',
      'Alpine',
      'Caldera',
      'Ember',
      'North',
      'Beacon',
      'Shore',
      'Summit'
    ][i] ?? 'Member',
  role: i === 0 ? 'leader' : i === 1 ? 'officer' : 'member',
  has_account: i >= 9,
  active_invite_code:
    i === 7 || i === 8
      ? { code: 'EXAMPLE' + i, expires_at: '2099-05-08T14:00:00Z' }
      : null
}))
const newCode = 'EXAMPLE-CODE'
function row(i: number): InviteCode {
  const player = members[(i + 7) % members.length]!
  return {
    id: 'sample-' + i,
    guild_code: 'SAMPLE',
    player_id: player.player_id,
    display_name: i === 98 ? 'End of history' : player.display_name,
    created_at: new Date(Date.UTC(2026, 4, 1 - i, 14)).toISOString(),
    code: i < 2 ? player.active_invite_code!.code : null,
    expires_at:
      i < 2
        ? '2099-05-08T14:00:00Z'
        : new Date(Date.UTC(2026, 4, 8 - i, 14)).toISOString(),
    used_at:
      i % 3 === 2 ? new Date(Date.UTC(2026, 4, 2 - i, 2)).toISOString() : null,
    revoked_at:
      i > 2 && i % 3 === 0
        ? new Date(Date.UTC(2026, 4, 2 - i, 2)).toISOString()
        : null
  }
}

function example(mode: 'normal' | 'retry' | 'uncertain' | 'changed'): Story {
  return {
    beforeEach: () => {
      const original = window.fetch
      const clipboard = Object.getOwnPropertyDescriptor(navigator, 'clipboard')
      const href = location.href
      history.replaceState(history.state, '', '#users')
      Object.defineProperty(navigator, 'clipboard', {
        configurable: true,
        value: {
          writeText: async (value: string) => {
            if (mode !== 'normal' || value !== newCode)
              throw new Error('Clipboard unavailable')
            performance.mark('directory-example:copy')
          }
        }
      })
      let roster = members.slice()
      let codes = Array.from({ length: 100 }, (_, i) => row(i))
      let reads = 0
      let codeReads = 0
      const failed = () => Response.json({}, { status: 503 })
      window.fetch = async (input, init) => {
        const { pathname: path, searchParams: params } = new URL(
          input instanceof Request ? input.url : String(input),
          location.origin
        )
        if (path === '/api/admin/users/guilds') return Response.json({ guilds })
        if (path === '/api/admin/users/search')
          return Response.json({ total: 0, users: [] })
        const guild = params.get('guild_code')
        if (path === '/api/admin/invite-codes/guild-members') {
          reads++
          if (mode === 'retry' && reads === 1) return failed()
          if (mode === 'changed' && reads > 1)
            roster = roster.map((p, i) =>
              i === 0 ? { ...p, has_account: true } : p
            )
          return Response.json({
            members:
              guild === 'NONE'
                ? []
                : guild === 'EXAMPLE'
                  ? members.slice(0, 6)
                  : roster
          })
        }
        if (path === '/api/admin/invite-codes') {
          if (init?.method === 'POST') {
            performance.mark('directory-example:create')
            const body = JSON.parse(String(init.body))
            const invite = { code: newCode, expires_at: '2099-07-08T14:00:00Z' }
            roster = roster.map((p) =>
              p.player_id === body.player_id
                ? { ...p, active_invite_code: invite }
                : p
            )
            codes = [
              {
                ...row(0),
                id: 'created',
                player_id: body.player_id,
                display_name: body.display_name,
                created_at: '2026-07-01T14:00:00Z',
                ...invite
              },
              ...codes.slice(0, 99)
            ]
            return mode === 'uncertain'
              ? failed()
              : Response.json({ success: true, ...invite })
          }
          if (init?.method === 'DELETE') {
            performance.mark('directory-example:revoke')
            const target = codes.find((item) => item.id === params.get('id'))
            if (!target) return failed()
            if (mode !== 'uncertain') {
              roster = roster.map((p) =>
                p.player_id === target.player_id
                  ? { ...p, active_invite_code: null }
                  : p
              )
              codes = codes.map((item) =>
                item === target
                  ? { ...item, code: null, revoked_at: '2026-07-03T12:00:00Z' }
                  : item
              )
            }
            return Response.json({ success: true })
          }
          performance.mark('directory-example:history')
          if (mode === 'retry' && ++codeReads === 1) return failed()
          return Response.json({ codes: guild === 'SAMPLE' ? codes : [] })
        }
        if (path.startsWith('/api/')) return Response.json({})
        return original(input, init)
      }
      return () => {
        window.fetch = original
        if (clipboard) Object.defineProperty(navigator, 'clipboard', clipboard)
        else Reflect.deleteProperty(navigator, 'clipboard')
        for (const action of ['create', 'revoke', 'history', 'copy'])
          performance.clearMarks('directory-example:' + action)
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
export const Normal = example('normal')
export const Retry = example('retry')
export const Uncertain = example('uncertain')
export const Changed = example('changed')

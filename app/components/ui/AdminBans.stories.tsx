import type { Meta, StoryObj } from '@storybook/nextjs-vite'
import { AdminDashboard } from '@/app/(dashboard)/admin/feature-releases/AdminDashboard'
import { ExampleShell } from '../../../.storybook/fixtures/ExampleShell'

const meta: Meta = {
  title: 'UI/Admin bans',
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

import type { BanRow } from '@/app/(dashboard)/admin/feature-releases/ban-ledger'

const account = {
  id: 3,
  user_id: 'example-account',
  display_name: 'Signal Relay',
  email: 'sample.address.for.wrapping@example.com',
  discord_user_id: 'example-discord',
  player_id: 'example-player',
  role: 'member',
  guild_code: 'SAMPLE',
  is_app_admin: false,
  is_alpha_tester: false,
  is_beta_tester: false,
  source: 'player_mapping'
}
function record(
  id: string,
  type: BanRow['subject_type'],
  value: string
): BanRow {
  return {
    id,
    subject_type: type,
    subject_value: value,
    ban_group_id: 'example-group',
    auth_user_id: 'example-account',
    reason: 'Account review requested',
    banned_by: null,
    banned_at: '2026-03-01T16:00:00Z',
    expires_at: null,
    lifted_at: null,
    lifted_by: null,
    lift_reason: null
  }
}

function example(
  mode: 'create' | 'unconfirmed' | 'records' | 'retained' | 'retry'
): Story {
  return {
    beforeEach: () => {
      const original = window.fetch
      const href = location.href
      history.replaceState(history.state, '', '#users')
      let active =
        mode === 'create' || mode === 'unconfirmed'
          ? []
          : [
              record('email', 'email', account.email),
              record(
                'player',
                'player_id',
                'sample-long-unbroken-player-reference-for-a-small-screen'
              )
            ]
      const archive = {
        ...record('old', 'email', 'archive@example.com'),
        ban_group_id: 'example-history',
        banned_at: '2025-04-01T14:00:00Z',
        expires_at: '2025-04-08T14:00:00Z',
        reason: 'Temporary access restriction'
      }
      const past: BanRow[] = [archive]
      let reads = 0
      let older = 0
      window.fetch = async (input, init) => {
        const { pathname: path, searchParams: params } = new URL(
          input instanceof Request ? input.url : String(input),
          location.origin
        )
        if (path === '/api/admin/users/guilds')
          return Response.json({ guilds: [] })
        if (path === '/api/admin/users/search')
          return Response.json({ total: 1, users: [account] })
        if (path === '/api/admin/users/bans/lift' && init?.method === 'POST') {
          performance.mark('directory-example:lift')
          const data = JSON.parse(String(init.body))
          const count = active.length
          if (mode !== 'retained') {
            past.unshift(
              ...active.map((item) => ({
                ...item,
                lifted_at: '2026-04-17T09:20:00Z',
                lift_reason: data.lift_reason
              }))
            )
            active = []
          }
          return Response.json({ success: true, liftedCount: count })
        }
        if (path === '/api/admin/users/bans' && init?.method === 'POST') {
          performance.mark('directory-example:ban')
          const body = JSON.parse(String(init.body))
          const requested: BanRow['subject_type'][] = body.subject_types
          active = requested.map((type) => ({
            ...record(type, type, account[type]),
            reason: body.reason,
            expires_at: body.expires_at
          }))
          if (mode === 'unconfirmed') return Response.json({}, { status: 503 })
          return Response.json({
            success: true,
            ban_group_id: 'example-group',
            bans: active,
            unresolved: []
          })
        }
        if (path === '/api/admin/users/bans') {
          const more = params.has('history_cursor')
          if (mode === 'retry' && (more ? older++ === 0 : reads++ === 0))
            return Response.json({}, { status: 503 })
          return Response.json({
            activeBans: active,
            historyBans: more
              ? [
                  {
                    ...archive,
                    id: 'older',
                    subject_type: 'player_id',
                    subject_value: 'example-archived-player'
                  }
                ]
              : past,
            historyHasMore: !more,
            nextHistoryCursor: more ? null : 'example-cursor'
          })
        }
        if (path.startsWith('/api/')) return Response.json({})
        return original(input, init)
      }
      return () => {
        window.fetch = original
        performance.clearMarks('directory-example:ban')
        performance.clearMarks('directory-example:lift')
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
export const Create = example('create')
export const Unconfirmed = example('unconfirmed')
export const Records = example('records')
export const Retained = example('retained')
export const Retry = example('retry')

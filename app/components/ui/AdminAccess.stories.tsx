import type { Meta, StoryObj } from '@storybook/nextjs-vite'
import { AdminDashboard } from '@/app/(dashboard)/admin/feature-releases/AdminDashboard'
import { ExampleShell } from '../../../.storybook/fixtures/ExampleShell'

const meta: Meta = {
  title: 'UI/Admin access',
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

const primary = {
  user_id: 'example-01',
  display_name: 'Signal Station',
  email: 'station@example.com',
  guild_code: 'SAMPLE',
  role: 'officer',
  granted_at: '2026-04-01T12:00:00Z',
  notes: 'Preview the upcoming raid planner',
  expires_at: null
}
const other = {
  ...primary,
  user_id: 'example-02',
  email: 'sample.very.long.contact.address.for.wrapping@example.com',
  role: 'leader',
  notes: null,
  expires_at: '2026-05-01T12:00:00Z'
}
const missing = {
  ...primary,
  user_id: 'example-03',
  display_name: 'No linked address',
  email: 'Unknown',
  role: null,
  guild_code: null,
  notes: null
}
const sampleAdmin = {
  user_id: 'example-04',
  email: 'example@example.com',
  display_name: 'Sample Admin',
  guild_code: 'SAMPLE',
  role: 'leader',
  is_app_admin: true,
  is_self: true
}

function example(
  mode: 'normal' | 'recover' | 'changed' | 'retained' | 'empty'
): Story {
  return {
    beforeEach: () => {
      const href = location.href
      history.replaceState(history.state, '', '#users')
      const original = window.fetch
      const reads = new Map<string, number>()
      const removed = new Set<string>()
      window.fetch = async (input, init) => {
        const { pathname: path } = new URL(
          input instanceof Request ? input.url : String(input),
          location.origin
        )
        const list = path.replace(/\/remove$/, '')
        if (
          [
            '/api/admin/app-admins',
            '/api/admin/alpha-testers',
            '/api/admin/beta-testers'
          ].includes(list)
        ) {
          if (init?.method === 'POST') {
            performance.mark('directory-example:remove')
            if (mode !== 'retained') removed.add(list)
            return Response.json({ success: true })
          }
          const n = (reads.get(list) ?? 0) + 1
          reads.set(list, n)
          if (n === 1 && mode === 'recover')
            return Response.json({}, { status: 503 })
          const sample =
            mode === 'changed' && n > 1
              ? { ...primary, email: 'changed@example.com' }
              : primary
          const rows = removed.has(list) ? [] : [sample]
          if (list === '/api/admin/app-admins')
            return Response.json({
              admins: [
                sampleAdmin,
                ...rows.map((row) => ({
                  user_id: row.user_id,
                  display_name: row.display_name,
                  email: row.email,
                  guild_code: 'SAMPLE',
                  role: 'officer',
                  is_app_admin: true,
                  is_self: false
                }))
              ]
            })
          return Response.json({
            testers: mode === 'empty' ? [] : [...rows, other, missing]
          })
        }
        if (path === '/api/admin/users/guilds')
          return Response.json({ guilds: [] })
        if (path === '/api/admin/users/search')
          return Response.json({ total: 0, users: [] })
        if (path.startsWith('/api/')) return Response.json({})
        return original(input, init)
      }
      return () => {
        window.fetch = original
        performance.clearMarks('directory-example:remove')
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
export const Lists = example('normal')
export const Retry = example('recover')
export const Changed = example('changed')
export const Retained = example('retained')
export const Empty = example('empty')

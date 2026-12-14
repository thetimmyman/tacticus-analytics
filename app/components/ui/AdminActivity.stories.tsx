import type { Meta, StoryObj } from '@storybook/nextjs-vite'
import { AdminDashboard } from '@/app/(dashboard)/admin/feature-releases/AdminDashboard'
import { ExampleShell } from '../../../.storybook/fixtures/ExampleShell'

const meta: Meta = {
  title: 'UI/Admin activity',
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

import { intervalMs } from '@/app/lib/analytics/profile-activity'
import { summarizeActivity } from '@/app/lib/analytics/summarize-profile-activity'

const now = Date.parse('2026-09-30T18:00:00Z')
const names = [
  { cluster_code: 'P1', display_name: 'Northern Pact' },
  { cluster_code: 'P2', display_name: 'Sunrise Alliance' }
]
const guilds = [
  'Silver Watch',
  'Dawn Patrol',
  'Violet Banner',
  'Amber Choir',
  'Winter Compass',
  'Dusk Runners',
  'Watchers of the Last Frozen Shore',
  ...Array.from({ length: 18 }, (_, i) => 'Expedition ' + (i + 1))
].map((display_name, index) => ({
  guild_code: 'EXAMPLE-' + index,
  display_name,
  cluster_code: index % 3 === 0 ? 'P1' : index % 3 === 1 ? 'P2' : null
}))
const platform = {
  cachedAt: new Date(now - 60000).toISOString(),
  summary: {
    registered_users: 1240,
    clusters_with_guilds: 35,
    distinct_guilds_battle: 612,
    player_mappings: 15840,
    distinct_players_battle: 8045,
    boss_battle_records: 1658520,
    guild_war_battles: 43852
  }
}

function sample(scope: URLSearchParams, mode: string) {
  const guild = scope.get('guild_code')
  const cluster = scope.get('cluster_code')
  const role = scope.get('role')
  const daysBack = Number(scope.get('days_back')) || 30
  const profiles = guilds.flatMap(({ guild_code, cluster_code }, i) => {
    if (
      (guild && guild !== guild_code) ||
      (cluster && cluster !== cluster_code) ||
      mode === 'empty'
    )
      return []
    return Array.from({ length: 30 - (i % 13) }, (_, j) => {
      const days = (((j * 59 + i * 7) % 53) / 52) ** 2 * (4 + i * 3)
      const seen = mode === 'older' ? 110 : days
      return {
        guild_code,
        role: !j ? 'leader' : j < 5 ? 'officer' : 'member',
        last_active_at:
          (j + i * 2) % 19 === 0
            ? null
            : new Date(now - seen * intervalMs).toISOString()
      }
    }).filter((row) => !role || row.role === role)
  })
  return summarizeActivity({
    profiles,
    guilds,
    configs: guilds,
    names,
    daysBack,
    now
  })
}

function example(mode: 'normal' | 'empty' | 'older' | 'retry' | 'slow'): Story {
  return {
    beforeEach: () => {
      const original = window.fetch
      const href = location.href
      history.replaceState(history.state, '', '#activity')
      let requests = 0
      let totals = 0
      window.fetch = async (input, init) => {
        const { pathname, searchParams } = new URL(
          input instanceof Request ? input.url : String(input),
          location.origin
        )
        if (pathname === '/api/admin/users/guilds')
          return Response.json({ guilds: [] })
        if (pathname === '/api/admin/users/search')
          return Response.json({ total: 0, users: [] })
        if (pathname === '/api/admin/platform-summary') {
          if (mode === 'retry' && totals++ === 0)
            return Response.json({}, { status: 503 })
          return Response.json(platform)
        }
        if (pathname === '/api/admin/activity-analytics') {
          performance.mark('directory-example:report')
          if (mode === 'retry' && requests++ === 0)
            return Response.json({}, { status: 503 })
          if (mode === 'slow' && searchParams.get('days_back') === '7')
            await new Promise((done) => setTimeout(done, 1200))
          return Response.json(sample(searchParams, mode))
        }
        if (pathname.startsWith('/api/')) return Response.json({})
        return original(input, init)
      }
      return () => {
        window.fetch = original
        performance.clearMarks('directory-example:report')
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
export const Empty = example('empty')
export const Older = example('older')
export const Retry = example('retry')
export const Slow = example('slow')

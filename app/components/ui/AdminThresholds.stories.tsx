import type { Meta, StoryObj } from '@storybook/nextjs-vite'
import { AdminDashboard } from '@/app/(dashboard)/admin/feature-releases/AdminDashboard'
import { ExampleShell } from '../../../.storybook/fixtures/ExampleShell'

const meta: Meta = {
  title: 'UI/Admin thresholds',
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

import { RARITY_HIERARCHY } from '@tacticus/app-core/rarity-utils'
import {
  levels,
  thresholdEndpoint,
  type Threshold
} from '@/app/(dashboard)/admin/feature-releases/threshold-editor'
import { getRankName } from '@/app/lib/tacticus/ranks'

const entries: Threshold[] = RARITY_HIERARCHY.flatMap((rarity, i) =>
  levels.map((strength_level, j) => {
    const index = (5 - i) * 3 + j
    return {
      rarity,
      strength_level,
      id: 'level-' + i + '-' + j,
      min_rank_index: index,
      min_rank: getRankName(index),
      min_ability_active: index === 0 ? null : Math.min(60, 5 + 3 * index),
      min_ability_passive: index === 0 ? 0 : Math.min(60, 4 + 3 * index),
      notes:
        j === 2
          ? 'Used for roster scoring when global thresholds apply.'
          : null,
      updated_at: '2026-09-01T16:32:00.182349+00:00'
    }
  })
)

function example(
  mode:
    'normal' | 'empty' | 'partial' | 'retry' | 'conflict' | 'lost' | 'removed'
): Story {
  return {
    beforeEach: () => {
      const original = window.fetch
      const href = location.href
      history.replaceState(history.state, '', '#thresholds')
      let rows =
        mode === 'empty'
          ? []
          : mode === 'partial'
            ? entries.filter((row) => row.strength_level !== 'Strong')
            : entries
      let requests = 0
      let writes = 0
      window.fetch = async (input, init) => {
        const { pathname } = new URL(
          input instanceof Request ? input.url : String(input),
          location.origin
        )
        if (pathname === '/api/admin/users/guilds')
          return Response.json({ guilds: [] })
        if (pathname === '/api/admin/users/search')
          return Response.json({ total: 0, users: [] })
        if (pathname === thresholdEndpoint) {
          if (mode === 'retry' && requests++ === 0)
            return Response.json({}, { status: 503 })
          return Response.json({ thresholds: rows })
        }
        if (
          pathname.startsWith(thresholdEndpoint + '/') &&
          init?.method === 'PUT'
        ) {
          performance.mark('directory-example:PUT')
          const row = rows.find(
            (item) => pathname === thresholdEndpoint + '/' + item.id
          )
          if (
            !row ||
            new Headers(init.headers).get('if-match') !==
              JSON.stringify(row.updated_at)
          )
            return Response.json({}, { status: 409 })
          if (mode === 'removed') {
            rows = rows.filter((item) => item.id !== row.id)
            return Response.json({}, { status: 409 })
          }
          const updated_at = new Date(
            Date.UTC(2026, 8, 3, 12, ++writes)
          ).toISOString()
          if (mode === 'conflict' && writes === 1) {
            rows = rows.map((item) =>
              item.id === row.id
                ? {
                    ...row,
                    updated_at,
                    min_ability_active: 46,
                    notes: 'Changed by another editor.'
                  }
                : item
            )
            return Response.json({}, { status: 409 })
          }
          const threshold = {
            ...row,
            ...JSON.parse(String(init.body)),
            updated_at
          }
          rows = rows.map((item) => (item.id === row.id ? threshold : item))
          if (mode === 'lost') return Response.json({}, { status: 503 })
          return Response.json({ threshold })
        }
        if (pathname.startsWith('/api/')) return Response.json({})
        return original(input, init)
      }
      return () => {
        window.fetch = original
        performance.clearMarks('directory-example:PUT')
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
export const Partial = example('partial')
export const Retry = example('retry')
export const Changed = example('conflict')
export const Lost = example('lost')
export const Removed = example('removed')

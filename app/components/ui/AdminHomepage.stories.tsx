import type { Meta, StoryObj } from '@storybook/nextjs-vite'
import { AdminDashboard } from '@/app/(dashboard)/admin/feature-releases/AdminDashboard'
import { ExampleShell } from '../../../.storybook/fixtures/ExampleShell'

const meta: Meta = {
  title: 'UI/Admin homepage',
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

import type { CarouselItem } from '@/app/(dashboard)/admin/feature-releases/carousel-model'

const sample: CarouselItem = {
  id: 'launch',
  title: 'Season reports',
  description: 'Compare your best teams against the previous season.',
  link_url: '/guild-recap',
  item_type: 'news',
  promo_code: null,
  is_active: true,
  priority: 20,
  starts_at: null,
  expires_at: null,
  created_at: '2026-05-01T12:00:00Z',
  updated_at: '2026-05-01T12:00:00.527081Z'
}
const posts: CarouselItem[] = [
  sample,
  {
    ...sample,
    id: 'reward',
    title: 'Weekend reward',
    item_type: 'promo',
    description: 'Enter this in the in-game store.',
    promo_code: 'EXAMPLE-REWARD',
    priority: 18,
    link_url: 'https://example.com/promo'
  },
  {
    ...sample,
    id: 'meet',
    title: 'Guild meeting',
    item_type: 'event',
    starts_at: '2099-09-15T14:00:00+00:00',
    expires_at: '2099-09-17T14:00:00+00:00',
    priority: 17,
    description: 'Bring your season highlights.'
  },
  {
    ...sample,
    id: 'hidden',
    title: 'Draft schedule',
    item_type: 'announcement',
    is_active: false,
    priority: 16,
    description: 'Dates are still being reviewed.'
  },
  {
    ...sample,
    id: 'expired',
    title: 'Last season',
    priority: 15,
    expires_at: '2026-07-01T13:05:00Z',
    description: 'Previous results are in the archive.'
  },
  ...Array.from({ length: 9 }, (_, i) => ({
    ...sample,
    id: 'community-' + i,
    title: 'Community update ' + (i + 1),
    description: 'Find new guides for your next raid.',
    priority: 12 - i
  }))
]

function example(
  mode: 'normal' | 'empty' | 'conflict' | 'retry' | 'uncertain'
): Story {
  return {
    beforeEach: () => {
      const original = window.fetch
      const href = location.href
      const clipboard = Object.getOwnPropertyDescriptor(navigator, 'clipboard')
      Object.defineProperty(navigator, 'clipboard', {
        configurable: true,
        value: {
          writeText: async () => {
            throw new Error('Unavailable')
          }
        }
      })
      history.replaceState(history.state, '', '#homepage')
      let rows = mode === 'empty' ? [] : posts.slice()
      let reads = 0
      let writes = 0
      window.fetch = async (input, init) => {
        const path = new URL(
          input instanceof Request ? input.url : String(input),
          location.origin
        ).pathname
        if (path === '/api/admin/users/guilds')
          return Response.json({ guilds: [] })
        if (path === '/api/admin/users/search')
          return Response.json({ total: 0, users: [] })
        if (path.startsWith('/api/admin/carousel')) {
          if (!init?.method || init.method === 'GET') {
            if (mode === 'retry' && reads++ === 0)
              return Response.json({}, { status: 503 })
            return Response.json({ items: rows })
          }
          performance.mark('directory-example:' + init.method)
          const item = rows.find((row) => path.endsWith('/' + row.id))
          if (
            init.method !== 'POST' &&
            (!item ||
              new Headers(init.headers).get('if-match') !==
                JSON.stringify(item.updated_at))
          )
            return Response.json({}, { status: 409 })
          const updated_at = new Date(
            Date.UTC(2026, 10, 15, 12, ++writes)
          ).toISOString()
          if (mode === 'conflict' && item) {
            rows = rows.map((row) =>
              row.id === item.id
                ? { ...row, updated_at, title: 'Updated elsewhere' }
                : row
            )
            return Response.json({}, { status: 409 })
          }
          if (item && init.method === 'DELETE') {
            rows = rows.filter((row) => row.id !== item.id)
            return Response.json({ id: item.id, success: true })
          }
          const saved = {
            ...(item ?? {
              ...sample,
              id: 'new-' + writes,
              created_at: updated_at
            }),
            ...JSON.parse(String(init.body)),
            updated_at
          }
          rows = [saved, ...rows.filter((row) => row.id !== saved.id)]
          if (mode === 'uncertain') return Response.json({}, { status: 503 })
          return Response.json({ item: saved })
        }
        if (path.startsWith('/api/')) return Response.json({})
        return original(input, init)
      }
      return () => {
        window.fetch = original
        if (clipboard) Object.defineProperty(navigator, 'clipboard', clipboard)
        else Reflect.deleteProperty(navigator, 'clipboard')
        for (const method of ['POST', 'PUT', 'DELETE'])
          performance.clearMarks('directory-example:' + method)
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
export const Conflict = example('conflict')
export const Retry = example('retry')
export const Uncertain = example('uncertain')

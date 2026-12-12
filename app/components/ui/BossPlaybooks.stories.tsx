import type { Meta, StoryObj } from '@storybook/nextjs-vite'
import { HeroCatalog } from '@/app/lib/catalogs/heroes'
import { ExampleShell } from '../../../.storybook/fixtures/ExampleShell'
import { exampleTeam } from '../../../.storybook/fixtures/officer-review'
import {
  exampleHub,
  library,
  rotations,
  playbookApi
} from '../../../.storybook/fixtures/boss-playbooks'
import { BossPlaybooksClient } from '@/app/(dashboard)/boss-playbooks/BossPlaybooksClient'

import { PlaybooksFrame } from '@/app/(dashboard)/boss-playbooks/PlaybooksFrame'

const catalog = new HeroCatalog(
  exampleTeam.map((row, index) => ({
    displayName: row.display_name,
    unitId: 'unit-' + index,
    engineId: 'unit-' + index,
    faction: 'Example',
    traits: [],
    category: 'hero' as const,
    iconUrl: row.web_icon_url
  }))
)
const meta: Meta = {
  title: 'UI/Boss Playbooks',
  parameters: {
    layout: 'fullscreen',
    nextjs: { navigation: { pathname: '/boss-playbooks' } }
  },
  beforeEach: ({ id }) => {
    const original = window.fetch
    const respond = playbookApi(id.split('--').at(-1) ?? 'officer')
    window.fetch = async (input, init) => {
      const url = new URL(
        input instanceof Request ? input.url : String(input),
        location.origin
      )
      const method =
        init?.method ?? (input instanceof Request ? input.method : 'GET')
      if (url.pathname.startsWith('/api/')) return respond(url, method)
      if (method !== 'GET') return new Response(null, { status: 405 })
      return original(input, init)
    }
    return () => {
      window.fetch = original
    }
  },
  render: (_, { id }) => {
    const scene = id.split('--').at(-1) ?? 'officer'
    return (
      <ExampleShell
        role={scene === 'member' ? 'member' : 'officer'}
        seed={(client) => client.setQueryData(['hero-catalog'], catalog)}
      >
        <PlaybooksFrame>
          <BossPlaybooksClient
            currentSeasonIndex={1}
            allSeasons={rotations}
            playbooks={library}
            seasonalHub={scene === 'library' ? null : exampleHub(scene)}
          />
        </PlaybooksFrame>
      </ExampleShell>
    )
  }
}
export default meta
type Story = StoryObj<typeof meta>
export const Officer: Story = {}
export const Member: Story = {}
export const Empty: Story = {}
export const Library: Story = {}
export const Retry: Story = {}
export const Blank: Story = {}
export const BrokenArt: Story = {}
export const TargetsOnly: Story = {}
export const Unavailable: Story = {}
export const RetrySave: Story = {}

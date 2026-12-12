import type { Meta, StoryObj } from '@storybook/nextjs-vite'
import { HeroCatalog } from '@/app/lib/catalogs/heroes'
import { ExampleShell } from '../../../.storybook/fixtures/ExampleShell'
import {
  planningApi,
  rotations,
  seasonConfigs
} from '../../../.storybook/fixtures/season-planning'
import { BossAssignmentsHeader } from '@/app/(dashboard)/boss-assignments/components/BossAssignmentsHeader'
import SeasonPlannerClient from '@/app/(dashboard)/boss-assignments/season-planner/SeasonPlannerClient'

const catalog = new HeroCatalog(
  [
    ['Bellator', 'ultraInceptorSgt'],
    ['Eldryon', 'eldarFarseer'],
    ['Re’vas', 'tauCrisis']
  ].map(([displayName = '', unitId = '']) => ({
    displayName,
    unitId,
    engineId: unitId,
    faction: 'Example',
    traits: [],
    category: 'hero' as const,
    iconUrl: '/images/portraits/' + unitId + '.webp'
  }))
)
const meta: Meta = {
  title: 'UI/Season Planning',
  parameters: {
    layout: 'fullscreen',
    nextjs: { navigation: { pathname: '/boss-assignments/season' } }
  },
  beforeEach: ({ id }) => {
    const original = window.fetch
    const respond = planningApi(id.split('--').at(-1) ?? 'officer')
    window.fetch = async (input, init) => {
      const url = new URL(
        input instanceof Request ? input.url : String(input),
        location.origin
      )
      const method =
        init?.method ?? (input instanceof Request ? input.method : 'GET')
      if (url.pathname.startsWith('/api/')) return respond(url, method, init)
      if (method !== 'GET') return new Response(null, { status: 405 })
      return original(input, init)
    }
    return () => {
      window.fetch = original
    }
  },
  render: (_, { id }) => {
    const member = id.endsWith('--saved-member')
    const desktop =
      member || id.endsWith('--saved-officer') || id.endsWith('--delete-error')
    return (
      <ExampleShell
        role={member ? 'member' : 'officer'}
        seed={(client) => client.setQueryData(['hero-catalog'], catalog)}
      >
        <div className="min-w-0 space-y-(--kit-gap)">
          <BossAssignmentsHeader hasSeasonAccess hasSeasonStart={!desktop} />
          <SeasonPlannerClient
            currentSeasonIndex={1}
            canEdit={!member}
            desktopMode={desktop}
            savedSeasons={['112', '111']}
            initialSeason="112"
            initialConfigId="example-first"
            liveConfigId="example-first"
            allSeasons={rotations}
            seasonConfigResolutions={seasonConfigs}
          />
        </div>
      </ExampleShell>
    )
  }
}
export default meta
type Story = StoryObj<typeof meta>
export const Officer: Story = {}
export const Empty: Story = {}
export const Solo: Story = {}
export const Failed: Story = {}
export const GenerationError: Story = {}
export const ListError: Story = {}
export const LoadError: Story = {}
export const SaveError: Story = {}
export const StrategyError: Story = {}
export const SwapError: Story = {}
export const OptimizerError: Story = {}
export const ManyPriorities: Story = {}
export const SharedName: Story = {}
export const SavedMember: Story = {}
export const SavedOfficer: Story = {}
export const DeleteError: Story = {}

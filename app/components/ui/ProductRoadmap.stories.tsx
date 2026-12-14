import type { Meta, StoryObj } from '@storybook/nextjs-vite'
import { PublicNav } from '@/app/components/navigation/PublicNav'
import { Roadmap } from '@/app/(public)/community/roadmap/Roadmap'
import {
  roadmapItem,
  type RoadmapItem
} from '@/app/(public)/community/roadmap/roadmap-items'

const meta: Meta = {
  title: 'UI/Product roadmap',
  parameters: {
    layout: 'fullscreen',
    nextjs: { navigation: { pathname: '/community/roadmap' } }
  }
}
export default meta
type Story = StoryObj<typeof meta>

const rows = [
  [
    'Maps',
    'Plan the next war. Compare zones and review assignments with your guild.',
    'public',
    '/wars/maps'
  ],
  [
    'Season planner',
    'Coordinate the next series of raid targets.',
    'public',
    '/boss-assignments/season'
  ],
  ['Team library', null, 'public', null],
  [
    'Player results',
    'See individual attack history and compare your scores by season.',
    'public',
    '/player-stats'
  ],
  [
    'Guild roster',
    'Browse a player’s characters and compare upgrades.',
    'public',
    '/roster'
  ],
  [
    'Recap',
    'ReviewPreviousEncountersAcrossTheEntireSeasonInOneContinuousReport',
    'public',
    '/example'
  ],
  [
    'Member trends',
    'Plan for your guild’s next season.',
    'beta',
    '/guild-trends'
  ],
  ['War analysis', 'Compare offensive teams.', 'beta', '/wars/analyze/team'],
  ['Charts', 'Follow experimental performance metrics.', 'alpha', null],
  [
    'Progress review',
    'Review the board and highlight close finishes.',
    'coming_soon',
    null
  ]
] as const
function items(viewer: 'member' | 'guest') {
  return rows
    .map(([display_name, description, release_stage, route]) =>
      roadmapItem({ display_name, description, release_stage, route }, viewer)
    )
    .filter((item): item is RoadmapItem => item !== null)
}
function frame(data: RoadmapItem[] | null, guest = false) {
  return (
    <main id="main-content">
      <PublicNav />
      <Roadmap items={data} isGuest={guest} />
    </main>
  )
}
export const Releases: Story = { render: () => frame(items('guest'), true) }
export const Member: Story = { render: () => frame(items('member')) }
export const NoReleases: Story = { render: () => frame([]) }
export const Unavailable: Story = { render: () => frame(null) }

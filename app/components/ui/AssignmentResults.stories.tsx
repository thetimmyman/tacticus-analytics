import type { Meta, StoryObj } from '@storybook/nextjs-vite'
import { ExampleShell } from '../../../.storybook/fixtures/ExampleShell'
import { exampleTokenResults } from '../../../.storybook/fixtures/performance'
import { BossAssignmentsHeader } from '@/app/(dashboard)/boss-assignments/components/BossAssignmentsHeader'
import PerformanceLeaderboardClient from '@/app/(dashboard)/boss-assignments/performance/PerformanceLeaderboardClient'

function Report({ scene }: { scene: string }) {
  const member = scene === 'member'
  return (
    <ExampleShell role={member ? 'member' : 'officer'}>
      <div className="min-w-0 space-y-(--kit-gap)">
        <BossAssignmentsHeader hasSeasonAccess={!member} hasSeasonStart />
        <PerformanceLeaderboardClient
          tokenPerformance={
            scene === 'failed'
              ? null
              : scene === 'empty'
                ? {}
                : exampleTokenResults(new URLSearchParams())
          }
          latestSeason="112"
          selectedSeason={member ? '111' : '112'}
          guildCode="EXAMPLE"
        />
      </div>
    </ExampleShell>
  )
}

const meta: Meta = {
  title: 'UI/Assignment Results',
  parameters: {
    layout: 'fullscreen',
    nextjs: {
      navigation: {
        pathname: '/boss-assignments/performance',
        query: { season: '112' }
      }
    }
  },
  render: (_, { id }) => <Report scene={id.split('--').at(-1) ?? 'officer'} />
}
export default meta
type Story = StoryObj<typeof meta>
export const Officer: Story = {}
export const Member: Story = {
  parameters: { nextjs: { navigation: { query: { season: '111' } } } }
}
export const Empty: Story = {}
export const Failed: Story = {}

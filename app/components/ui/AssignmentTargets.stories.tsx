import type { Meta, StoryObj } from '@storybook/nextjs-vite'
import { ExampleShell } from '../../../.storybook/fixtures/ExampleShell'
import { exampleWindow } from '../../../.storybook/fixtures/assignments'
import {
  actualTargets,
  exampleOps,
  targetExamples
} from '../../../.storybook/fixtures/assignment-targets'
import TargetsClient from '@/app/(dashboard)/boss-assignments/targets/TargetsClient'
import { BossAssignmentsHeader } from '@/app/(dashboard)/boss-assignments/components/BossAssignmentsHeader'

const meta: Meta = {
  title: 'UI/Assignment Targets',
  parameters: {
    layout: 'fullscreen',
    nextjs: {
      navigation: {
        pathname: '/boss-assignments/targets',
        query: { season: '112' }
      }
    }
  },
  beforeEach: ({ id }) => {
    const original = window.fetch
    const respond = targetExamples(id)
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
    const member = id.endsWith('--member')
    const admin = id.endsWith('--admin')
    const saved = id.endsWith('--saved')
    return (
      <ExampleShell role={member ? 'member' : 'officer'}>
        <div className="min-w-0 space-y-(--kit-gap)">
          <BossAssignmentsHeader hasSeasonAccess={!member} hasSeasonStart />
          <TargetsClient
            guildCode="EXAMPLE"
            perBossActuals={actualTargets}
            seasonOptions={exampleWindow}
            selectedSeason="112"
            canEdit={!member}
            canSeed={admin}
            canManageHerald={!admin && !member && !saved}
            opsSlice={exampleOps(id.endsWith('--ops-error'))}
            isCurrentSeason
            desktopMode={saved}
          />
        </div>
      </ExampleShell>
    )
  }
}
export default meta
type Story = StoryObj<typeof meta>
export const Officer: Story = {}
export const Member: Story = {}
export const Admin: Story = {}
export const Saved: Story = {}
export const Empty: Story = {}
export const Failed: Story = {}
export const SaveError: Story = {}
export const OpsError: Story = {}
export const Stale: Story = {}

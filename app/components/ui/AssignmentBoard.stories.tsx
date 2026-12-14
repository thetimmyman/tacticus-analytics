import type { Meta, StoryObj } from '@storybook/nextjs-vite'
import { ExampleShell } from '../../../.storybook/fixtures/ExampleShell'
import {
  exampleCurrent,
  exampleQueue,
  exampleWindow
} from '../../../.storybook/fixtures/assignments'
import { BossAssignmentsHeader } from '@/app/(dashboard)/boss-assignments/components/BossAssignmentsHeader'
import { AssignmentSeasonWindow } from '@/app/(dashboard)/boss-assignments/_components/AssignmentSeasonWindow'
import { BossAssignmentsReadOnlyBanner } from '@/app/(dashboard)/boss-assignments/_components/BossAssignmentsReadOnlyBanner'

import { useState } from 'react'
import { QueueViewPanel } from '@/app/(dashboard)/guild-management/upcoming-assignments/components/QueueViewPanel'
import { AssignmentFAQ } from '@/app/(dashboard)/guild-management/upcoming-assignments/components/AssignmentFAQ'

function Board({ scene }: { scene: string }) {
  const [failed, retry] = useState(scene === 'failed')
  const [stale, refresh] = useState(scene === 'stale')
  const member = scene === 'member'
  const empty = scene === 'empty'
  const estimated = scene === 'estimated'
  return (
    <ExampleShell role={member ? 'member' : 'officer'}>
      <div className="min-w-0 space-y-(--kit-gap)">
        <BossAssignmentsHeader hasSeasonAccess={!member} hasSeasonStart />
        <div className="space-y-(--kit-gap)">
          <AssignmentSeasonWindow options={exampleWindow} value="112" />
          <BossAssignmentsReadOnlyBanner canEdit={!member} />
          <QueueViewPanel
            season="112"
            guildCode="EXAMPLE"
            data={
              empty || failed
                ? null
                : estimated
                  ? {
                      ...exampleQueue,
                      planFreshness: {
                        ...exampleQueue.planFreshness!,
                        liveTokensSource: 'api_unavailable',
                        liveTokensCalledAt: null
                      }
                    }
                  : exampleQueue
            }
            live={empty || estimated ? null : exampleCurrent}
            loading={false}
            liveError={false}
            attacksMissing={failed}
            balancesMissing={failed}
            error={failed || stale ? 'Example interruption' : null}
            isStale={stale}
            onRefresh={() => {
              retry(false)
              refresh(false)
            }}
          />
          <AssignmentFAQ />
        </div>
      </div>
    </ExampleShell>
  )
}

const meta: Meta = {
  title: 'UI/Assignment Board',
  parameters: {
    layout: 'fullscreen',
    nextjs: {
      navigation: {
        pathname: '/boss-assignments/current',
        query: { season: '112' }
      }
    }
  },
  render: (_, { id }) => <Board scene={id.split('--').at(-1) ?? 'officer'} />
}
export default meta
type Story = StoryObj<typeof meta>
export const Officer: Story = {}
export const Member: Story = {}
export const Failed: Story = {}
export const Stale: Story = {}
export const Empty: Story = {}
export const Estimated: Story = {}

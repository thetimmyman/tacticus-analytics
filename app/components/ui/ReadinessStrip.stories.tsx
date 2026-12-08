import type { Meta, StoryObj } from '@storybook/react-vite'
import ReadinessStrip from '@/app/components/briefing/ReadinessStrip'
import {
  buildReadinessFigures,
  type ReadinessInput
} from '@/app/lib/briefing/readiness-figures'

/**
 * Home readiness strip with invented values. Render at 390px and 1440px in a dark
 * and a light theme; the states are ready, loading, not recorded and unavailable.
 */

const meta: Meta = {
  title: 'Briefing/Readiness strip',
  parameters: { layout: 'fullscreen' }
}

export default meta

type Story = StoryObj

const READY: ReadinessInput = {
  liveGuildRaid: { current: 2, max: 3, nextInSeconds: 4320 },
  liveBombs: { current: 1, max: 1, nextInSeconds: null },
  hasPlayerApiKey: true,
  summaryLoaded: true,
  boss: { displayName: 'Example Boss', hpPercentage: 42.4, loop: 3 },
  guildRank: 12,
  playerRank: 4
}

function Frame({ input }: { input: ReadinessInput }) {
  return (
    <div className="mx-auto max-w-[1760px] space-y-4 p-4 sm:px-6">
      <ReadinessStrip figures={buildReadinessFigures(input)} season="42" />
      <div className="rounded-lg border border-(--card-border) bg-(--card-bg) p-4 text-sm text-secondary-wh40k">
        Rest of the briefing follows here.
      </div>
    </div>
  )
}

export const Ready: Story = { render: () => <Frame input={READY} /> }

export const Loading: Story = {
  render: () => (
    <Frame input={{ ...READY, liveGuildRaid: null, liveBombs: null }} />
  )
}

export const NotRecorded: Story = {
  render: () => (
    <Frame
      input={{
        ...READY,
        liveGuildRaid: null,
        liveBombs: null,
        hasPlayerApiKey: false,
        boss: undefined,
        guildRank: null,
        playerRank: null
      }}
    />
  )
}

export const Unavailable: Story = {
  render: () => (
    <Frame
      input={{
        ...READY,
        liveGuildRaid: null,
        liveBombs: null,
        liveTokensTimedOut: true,
        summaryLoaded: false,
        boss: undefined
      }}
    />
  )
}

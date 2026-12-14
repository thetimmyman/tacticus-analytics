import RecentActivityClient from '@/app/(dashboard)/wars/[warId]/recent/RecentActivityClient'
import PerfectHitsClient from '@/app/(dashboard)/wars/[warId]/perfect/PerfectHitsClient'
import FailedAttemptsClient from '@/app/(dashboard)/wars/[warId]/failed/FailedAttemptsClient'
import WarPlayerStatsClient from '@/app/(dashboard)/wars/_components/WarPlayerStatsClient'
import { RadixTooltipProvider } from '@tacticus/ui-kit/radix-tooltip'
import BoardClient from '@/app/(dashboard)/wars/[warId]/board/BoardClient'
import ZoneStatsSection from '@/app/(dashboard)/wars/[warId]/board/ZoneStatsSection'
import type { Meta, StoryObj } from '@storybook/nextjs-vite'
import { ExampleShell } from '../../../.storybook/fixtures/ExampleShell'
import {
  detailScene,
  warDetailReads
} from '../../../.storybook/fixtures/war-detail'
import { WarSubnav } from '@/app/components/navigation/WarSubnav'
import WarLayoutClient from '@/app/(dashboard)/wars/_components/WarLayoutClient'
import WarSummaryClient from '@/app/(dashboard)/wars/[warId]/WarSummaryClient'
import { WarsFAQ } from '@/app/(dashboard)/wars/_components/WarsFAQ'

function MatchReport({ children }: { children: React.ReactNode }) {
  return (
    <ExampleShell role="member">
      <RadixTooltipProvider>
        <div className="min-w-0 space-y-(--kit-gap)">
          <WarSubnav mode={{ kind: 'detail', warId: 'example-war' }} />
          <WarLayoutClient warId="example-war">{children}</WarLayoutClient>
          <WarsFAQ />
        </div>
      </RadixTooltipProvider>
    </ExampleShell>
  )
}
const meta: Meta = {
  title: 'UI/War Detail',
  parameters: {
    layout: 'fullscreen',
    nextjs: {
      navigation: { pathname: '/wars/example-war', query: { season: '112' } }
    }
  },
  beforeEach: () => {
    const original = window.fetch
    const read = warDetailReads(detailScene())
    window.fetch = async (input, init) => {
      const url = new URL(
        input instanceof Request ? input.url : String(input),
        location.origin
      )
      if (url.pathname.startsWith('/api/')) {
        const method =
          init?.method ?? (input instanceof Request ? input.method : 'GET')
        if (method !== 'GET') return new Response(null, { status: 405 })
        return read(url)
      }
      return original(input, init)
    }
    return () => {
      window.fetch = original
    }
  },
  render: () => (
    <MatchReport>
      <WarSummaryClient warId="example-war" />
    </MatchReport>
  )
}
export default meta
type Story = StoryObj<typeof meta>
export const Final: Story = {}
export const Active: Story = {}
export const Defeat: Story = {}
export const Draw: Story = {}
export const Missing: Story = {}
export const Preparation: Story = {}
export const Pending: Story = {}
export const LongName: Story = {}
export const Retry: Story = {}
export const StatsError: Story = {}
export const ZonesError: Story = {}
export const Cancelled: Story = {}
export const NoDefense: Story = {}

function board(): Story {
  return {
    parameters: {
      nextjs: {
        navigation: {
          pathname: '/wars/example-war/board',
          query: { season: '112' }
        }
      }
    },
    render: () => (
      <MatchReport>
        <div className="space-y-(--kit-gap)">
          <BoardClient warId="example-war" />
          <ZoneStatsSection warId="example-war" />
        </div>
      </MatchReport>
    )
  }
}
export const BoardFinal: Story = board()
export const BoardActive: Story = board()
export const BoardOlder: Story = board()
export const BoardEmpty: Story = board()
export const BoardPreparation: Story = board()
export const BoardRetry: Story = board()
export const BoardZoneError: Story = board()
export const BoardLongName: Story = board()
export const BoardPending: Story = board()

function playersPage(side: 'guild' | 'opponent'): Story {
  return {
    parameters: {
      nextjs: {
        navigation: {
          pathname: '/wars/example-war/' + side,
          query: { season: '112' }
        }
      }
    },
    render: () => (
      <MatchReport>
        <WarPlayerStatsClient warId="example-war" side={side} />
      </MatchReport>
    )
  }
}
export const PlayersGuild: Story = playersPage('guild')
export const PlayersOpponent: Story = playersPage('opponent')
export const PlayersLongName: Story = playersPage('guild')
export const PlayersDefenders: Story = playersPage('guild')
export const PlayersAttackers: Story = playersPage('opponent')
export const PlayersRetry: Story = playersPage('guild')
export const PlayersEmpty: Story = playersPage('opponent')

function activityView(path: 'recent' | 'perfect' | 'failed' = 'recent'): Story {
  const Client =
    path === 'recent'
      ? RecentActivityClient
      : path === 'perfect'
        ? PerfectHitsClient
        : FailedAttemptsClient
  return {
    parameters: {
      nextjs: {
        navigation: {
          pathname: '/wars/example-war/' + path,
          query: { season: '112' }
        }
      }
    },
    render: () => (
      <MatchReport>
        <Client warId="example-war" />
      </MatchReport>
    )
  }
}
export const ActivityAll: Story = activityView()
export const ActivityPerfect: Story = activityView('perfect')
export const ActivityFailed: Story = activityView('failed')
export const ActivityEmpty: Story = activityView()
export const ActivityLongName: Story = activityView()
export const ActivityOlder: Story = activityView()
export const ActivityRetry: Story = activityView()
export const ActivityPartial: Story = activityView()
export const ActivityStalled: Story = activityView()

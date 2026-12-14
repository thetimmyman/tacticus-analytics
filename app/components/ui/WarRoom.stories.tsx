import type { Meta, StoryObj } from '@storybook/nextjs-vite'
import { RadixTooltipProvider } from '@tacticus/ui-kit/radix-tooltip'
import { ExampleShell } from '../../../.storybook/fixtures/ExampleShell'
import { warRoomApi } from '../../../.storybook/fixtures/war-room'
import MatchupGridClient from '@/app/(dashboard)/war-room/matchups/MatchupGridClient'
import WarRoomClient from '@/app/(dashboard)/war-room/WarRoomClient'

const meta: Meta = {
  title: 'UI/War Room',
  parameters: {
    layout: 'fullscreen',
    nextjs: { navigation: { pathname: '/war-room', query: { season: '112' } } }
  },
  beforeEach: () => {
    const original = window.fetch
    const fixture = warRoomApi()
    window.fetch = async (input, init) => {
      const url = new URL(
        input instanceof Request ? input.url : String(input),
        location.origin
      )
      if (url.pathname.startsWith('/api/')) return fixture(url, init)
      return original(input, init)
    }
    return () => {
      window.fetch = original
    }
  }
}
export default meta
type Story = StoryObj<typeof meta>
function room(canEdit = true, defense?: string): Story {
  return {
    render: () => (
      <ExampleShell role={canEdit ? 'officer' : 'member'}>
        <RadixTooltipProvider>
          <WarRoomClient
            canEdit={canEdit}
            showMatchups={!!defense}
            initialDefense={defense}
            raidSeason="112"
          />
        </RadixTooltipProvider>
      </ExampleShell>
    )
  }
}
export const Officer = room()
export const Member = room(false)
export const Unlinked = room(false)
export const RoomEmpty = room()
export const Switching = room()
export const PartnerError = room()
export const RankRetry = room()
export const RoomRetry = room()
export const SaveRetry = room()
export const RoomPending = room()
export const NoSnapshot = room()

export const SharedConflict = room()
export const PersonalEmpty = room(false)
export const PersonalFull = room(false)
export const PersonalRetry = room(false)
export const PersonalPending = room(false)
export const PersonalSaveRetry = room(false)
export const PersonalDeleteRetry = room(false)
export const LineRetry = room(false)

export const SnapshotRetry = room()
export const SnapshotPending = room()
export const NoCells = room()
export const NoPersonalUsage = room(false)

function grid(defense?: string): Story {
  return {
    parameters: {
      nextjs: {
        navigation: {
          pathname: '/war-room/matchups',
          query: { season: '112', ...(defense ? { defense } : {}) }
        }
      }
    },
    render: () => (
      <ExampleShell role="member">
        <RadixTooltipProvider>
          <MatchupGridClient raidSeason="112" initialDefense={defense} />
        </RadixTooltipProvider>
      </ExampleShell>
    )
  }
}
export const TeamDefense = room(false, 'CRIMJ')
export const Grid = grid()
export const SparseGrid = grid()
export const GridDefense = grid('CRIMJ')
export const GridPending = grid()
export const GridEmpty = grid()
export const GridRetry = grid()
export const GridUnreported = grid()
export const GridStale = grid()

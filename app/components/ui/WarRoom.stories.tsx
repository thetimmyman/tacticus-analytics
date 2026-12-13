import type { Meta, StoryObj } from '@storybook/nextjs-vite'
import { RadixTooltipProvider } from '@tacticus/ui-kit/radix-tooltip'
import { ExampleShell } from '../../../.storybook/fixtures/ExampleShell'
import { warRoomApi } from '../../../.storybook/fixtures/war-room'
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
function room(canEdit = true): Story {
  return {
    render: () => (
      <ExampleShell role={canEdit ? 'officer' : 'member'}>
        <RadixTooltipProvider>
          <WarRoomClient canEdit={canEdit} raidSeason="112" />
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

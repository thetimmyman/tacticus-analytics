import type { Meta, StoryObj } from '@storybook/nextjs-vite'
import MemberManagement from '@/app/(dashboard)/guild-management/members/MemberManagement'
import { ExampleShell } from '../../../.storybook/fixtures/ExampleShell'
import {
  exampleMembers,
  frames,
  memberRead
} from '../../../.storybook/fixtures/guild-members'

const meta: Meta = {
  title: 'UI/Guild Members',
  parameters: {
    layout: 'fullscreen',
    nextjs: { navigation: { pathname: '/guild-management/members' } }
  },
  beforeEach: () => {
    const original = window.fetch
    window.fetch = async (input, init) => {
      const url = new URL(
        input instanceof Request ? input.url : String(input),
        location.origin
      )
      if (url.pathname.startsWith('/api/')) {
        if (
          (init?.method ??
            (input instanceof Request ? input.method : 'GET')) !== 'GET'
        )
          return new Response(null, { status: 405 })
        return memberRead(url)
      }
      return original(input, init)
    }
    return () => {
      window.fetch = original
    }
  },
  render: (_, { id }) => {
    const scene = (name: string) => id.endsWith('--' + name)
    const members = scene('empty') ? [] : exampleMembers()
    return (
      <ExampleShell role="officer">
        <MemberManagement
          initialMembers={members}
          userRole={scene('leader') ? 'leader' : 'officer'}
          userGuildCode="EXAMPLE"
          claimedProfiles={members.filter((m) => m.user_id).length}
          initialVeteranCount={members.length ? 3 : 0}
          initialSeason={scene('no-season') ? '' : '112'}
          hasCluster={!scene('solo')}
          avatarFrames={frames}
          userTimezone="UTC"
        />
      </ExampleShell>
    )
  }
}
export default meta
type Story = StoryObj<typeof meta>
export const Officer: Story = {}
export const Leader: Story = {}
export const Solo: Story = {}
export const Empty: Story = {}
export const Inactive: Story = {}
export const Unavailable: Story = {}
export const NoSeason: Story = {}
export const ActivityError: Story = {}
export const RarityError: Story = {}

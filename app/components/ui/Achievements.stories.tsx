import type { Meta, StoryObj } from '@storybook/nextjs-vite'
import { ExampleShell } from '../../../.storybook/fixtures/ExampleShell'
import {
  awardPlayers,
  awardResponse
} from '../../../.storybook/fixtures/achievements'
import AchievementsClient from '@/app/(dashboard)/achievements/AchievementsClient'

const meta: Meta = {
  title: 'UI/Achievements',
  parameters: {
    layout: 'fullscreen',
    nextjs: { navigation: { pathname: '/achievements' } }
  },
  beforeEach: () => {
    const original = window.fetch
    let attempts = 0
    window.fetch = async (input, init) => {
      const url = new URL(
        input instanceof Request ? input.url : String(input),
        location.origin
      )
      if (url.pathname === '/api/player/achievements') {
        const scene =
          new URLSearchParams(window.location.search)
            .get('id')
            ?.split('--')[1] ?? ''
        const first = ++attempts <= 2
        const playerId = url.searchParams.get('playerId')
        if (scene === 'retry' && first)
          return Response.json({}, { status: 503 })
        if (playerId === 'example-long' || scene === 'loading')
          await new Promise((resolve) => setTimeout(resolve, 1400))
        return Response.json(
          awardResponse(
            playerId,
            scene === 'history' && !first ? 'collection' : scene
          )
        )
      }
      if (url.pathname.startsWith('/api/')) return Response.json({})
      return original(input, init)
    }
    return () => {
      window.fetch = original
    }
  }
}
export default meta
type Story = StoryObj<typeof meta>

function Example({ member = false }: { member?: boolean }) {
  return (
    <ExampleShell role={member ? 'member' : 'officer'}>
      <AchievementsClient
        initialPlayerId="example-self"
        viewerUserId="example-award-viewer"
        players={awardPlayers}
        canSelectPlayers={!member}
        viewerGuildLabel="Example Guild"
      />
    </ExampleShell>
  )
}
export const Collection: Story = { render: () => <Example /> }
export const Member: Story = { render: () => <Example member /> }
export const Fresh: Story = { render: () => <Example member /> }
export const Loading: Story = { render: () => <Example member /> }
export const History: Story = { render: () => <Example member /> }
export const Retry: Story = { render: () => <Example member /> }
export const Unlinked: Story = { render: () => <Example member /> }

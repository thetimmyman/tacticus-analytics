import type { Meta, StoryObj } from '@storybook/nextjs-vite'
import { ExampleShell } from '../../../.storybook/fixtures/ExampleShell'
import { replayHeroes } from '../../../.storybook/fixtures/replay-library'
import { exampleResponse } from '../../../.storybook/fixtures/global-lineups'
import MetaAnalysisClient from '@/app/(dashboard)/leaderboards/meta-analysis/MetaAnalysisClient'
import { readSelection } from '@/app/(dashboard)/leaderboards/meta-analysis/_utils/analysis'

const meta: Meta = {
  title: 'UI/Global Lineups',
  parameters: {
    layout: 'fullscreen',
    nextjs: { navigation: { pathname: '/leaderboards/meta-analysis' } }
  },
  beforeEach: () => {
    const original = window.fetch
    const calls = new Map<string, number>()
    window.fetch = async (input, init) => {
      const url = new URL(
        input instanceof Request ? input.url : String(input),
        location.origin
      )
      if (url.pathname.startsWith('/api/meta-analysis')) {
        const scene =
          new URLSearchParams(location.search).get('id')?.split('--')[1] ??
          'overview'
        const attempt = (calls.get(url.pathname) ?? 0) + 1
        calls.set(url.pathname, attempt)
        if (
          scene === 'loading' ||
          (scene === 'slow' && url.searchParams.get('encounterId') === '1')
        )
          await new Promise((resolve) => setTimeout(resolve, 1700))
        return exampleResponse(scene, url, attempt)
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
function Example({ selection = '' }: { selection?: string }) {
  return (
    <ExampleShell
      role="member"
      seed={(client) => client.setQueryData(['hero-catalog'], replayHeroes)}
    >
      <MetaAnalysisClient
        initialSeason="112"
        initialSelection={readSelection(
          new URLSearchParams(
            new URLSearchParams(window.location.search).has('season')
              ? window.location.search
              : selection
          )
        )}
      />
    </ExampleShell>
  )
}
export const Overview: Story = { render: () => <Example /> }
export const Disabled: Story = { render: () => <Example /> }
export const Empty: Story = { render: () => <Example /> }
export const Partial: Story = { render: () => <Example /> }
export const Stale: Story = { render: () => <Example /> }
export const Retry: Story = { render: () => <Example /> }
export const Loading: Story = { render: () => <Example /> }
export const Unknown: Story = {
  render: () => <Example selection="stage=L5&view=lineups" />
}
export const Direct: Story = {
  render: () => <Example selection="stage=L1&encounter=2&view=lineups" />
}
export const LineupError: Story = {
  render: () => <Example selection="stage=M3&encounter=1&view=lineups" />
}
export const Slow: Story = {
  render: () => <Example selection="stage=M3&view=lineups" />
}
export const AllRarities: Story = {
  render: () => (
    <Example selection="rarity=Mythic,Legendary,Epic,Rare,Uncommon,Common&firstPass=1" />
  )
}

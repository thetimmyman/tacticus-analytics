import type { Meta, StoryObj } from '@storybook/nextjs-vite'
import { GuildTrendsContainer } from '@/app/components/guild-trends/GuildTrendsContainer'
import { ExampleShell } from '../../../.storybook/fixtures/ExampleShell'
import {
  trendsRead,
  trends,
  clusterBosses
} from '../../../.storybook/fixtures/guild-trends'

const meta: Meta = {
  title: 'UI/Guild Trends',
  parameters: {
    layout: 'fullscreen',
    nextjs: { navigation: { pathname: '/guild-trends' } }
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
        return trendsRead(url)
      }
      return original(input, init)
    }
    return () => {
      window.fetch = original
    }
  },
  render: (_, { id }) => {
    const scene = (name: string) => id.endsWith('--' + name)
    const history = scene('empty')
      ? []
      : scene('unavailable')
        ? undefined
        : scene('sparse')
          ? trends
              .filter((r) => !['107', '111'].includes(r.season))
              .map((r, i) =>
                i === 0
                  ? {
                      ...r,
                      total_damage: 0,
                      avg_damage_per_token: null,
                      participation_rate: null,
                      reliability_score: null,
                      vs_cluster_percent: null
                    }
                  : r
              )
          : scene('single')
            ? trends.slice(-1)
            : trends
    return (
      <ExampleShell role={scene('member') ? 'member' : 'officer'}>
        <GuildTrendsContainer
          userGuildCode={scene('no-guild') ? '' : 'EXAMPLE'}
          clusterCode={scene('solo') ? '' : 'SAMPLE'}
          latestSeason="112"
          initialTrends={history}
          initialBosses={scene('comparison-error') ? undefined : clusterBosses}
        />
      </ExampleShell>
    )
  }
}
export default meta
type Story = StoryObj<typeof meta>
export const Officer: Story = {}
export const Member: Story = {}
export const Solo: Story = {}
export const Empty: Story = {}
export const Single: Story = {}
export const NoGuild: Story = {}
export const Unavailable: Story = {}
export const ComparisonError: Story = {}
export const RankingsError: Story = {}
export const TargetError: Story = {}
export const Sparse: Story = {}

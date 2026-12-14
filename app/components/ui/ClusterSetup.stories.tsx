import type { Meta, StoryObj } from '@storybook/nextjs-vite'
import type {
  ClusterGuildSummary,
  ClusterSummary,
  ClusterSetupIssue,
  OnboardingJobStatus
} from '@tacticus/app-core/onboarding.types'
import { OnboardingNav } from '@/app/components/navigation/OnboardingNav'
import Dashboard from '@/app/(public)/onboarding/dashboard/OnboardingDashboardClient'
import { sampleGuild, setupExample, setupJob } from './guild-setup.fixture'

const meta: Meta = {
  title: 'UI/Cluster setup',
  parameters: {
    layout: 'fullscreen',
    nextjs: { navigation: { pathname: '/onboarding/dashboard' } }
  }
}
export default meta
type Story = StoryObj<typeof meta>

const initial = setupExample({
  ...sampleGuild,
  guild_mode: 'new_guild',
  role_intent: 'leader',
  sync_status: 'complete',
  sync_progress: 100,
  sync_records_synced: 1432
})
const network: ClusterSummary = {
  id: 'sample-cluster',
  cluster_code: 'GROUP',
  display_name: 'Example Network',
  description: 'Raid results from our five chapters.',
  onboarding_completed: false,
  can_requeue: true
}
function team(
  code: string,
  name: string,
  status: OnboardingJobStatus | null
): ClusterGuildSummary {
  return {
    guild_code: code,
    display_name: name,
    enabled: true,
    onboarding_completed: status === 'completed',
    job: status
      ? {
          ...setupJob(status, code),
          attempts: status === 'queued' ? 0 : status === 'failed' ? 3 : 1,
          updated_at: new Date(Date.now() - 5 * 60 * 1000).toISOString()
        }
      : null
  }
}
const members = [
  team('WEST', 'West Chapter', 'failed'),
  team('EAST', 'East Chapter', 'processing'),
  team('NORTH', 'North Chapter', 'queued'),
  team('SAMPLE', 'Example Chapter', 'completed'),
  team(
    'SOUTH',
    'Example ExpeditionaryCompanyWithAnUnusuallyLongUnbrokenGuildName',
    null
  )
]
function example(
  group: ClusterSummary | null,
  rows: ClusterGuildSummary[],
  issue: ClusterSetupIssue | null = null
): Story {
  return {
    beforeEach: () => {
      let cluster = group
      let guilds = rows
      const original = window.fetch
      window.fetch = async (input, init) => {
        const { pathname } = new URL(
          input instanceof Request ? input.url : String(input),
          location.origin
        )
        if (!pathname.startsWith('/api/')) return original(input, init)
        if (pathname === '/api/onboarding/progress')
          return Response.json({
            progress: initial.initialProgress,
            cluster: issue ? network : cluster,
            clusterGuilds: issue ? members : guilds
          })
        const data = typeof init?.body === 'string' ? JSON.parse(init.body) : {}
        if (pathname === '/api/clusters/create-cluster') {
          if (data.cluster_code === 'GROUP')
            return Response.json({ error: 'Code in use' }, { status: 409 })
          cluster = {
            ...network,
            cluster_code: data.cluster_code,
            display_name: data.display_name,
            description: data.description
          }
          return Response.json({ success: true })
        }
        if (pathname === '/api/onboarding/cluster/requeue-guild') {
          guilds = guilds.map((guild) =>
            guild.guild_code === data.guildCode
              ? team(
                  guild.guild_code,
                  guild.display_name ?? 'Example',
                  'queued'
                )
              : guild
          )
          return Response.json({ success: true })
        }
        if (pathname === '/api/onboarding/cluster/add-guild') {
          if (data.guildCode === 'CHECK')
            return Response.json(
              { error: 'Check this guild.' },
              { status: 400 }
            )
          guilds = [team(data.guildCode, data.guildName, 'queued'), ...guilds]
          return Response.json({ success: true })
        }
        return Response.json({}, { status: 405 })
      }
      return () => {
        window.fetch = original
      }
    },
    render: () => (
      <main id="main-content">
        <OnboardingNav onLogout={() => {}} />
        <div className="mx-auto max-w-6xl px-4 py-4 sm:px-6 sm:py-6 lg:px-8">
          <Dashboard
            {...initial}
            initialCluster={group}
            initialClusterGuilds={rows}
            initialClusterIssue={issue}
          />
        </div>
      </main>
    )
  }
}
export const Owner = example(network, members)
export const Member = example(
  {
    ...network,
    can_requeue: false,
    display_name: 'ExampleExpeditionaryNetworkWithAnExtraLongUnbrokenTitle'
  },
  members
)
export const Create = example(null, [])
export const Partial = example(network, members.slice(-2), 'imports')
export const Missing = example(null, [], 'cluster')
export const Unavailable = example(network, [], 'guilds')

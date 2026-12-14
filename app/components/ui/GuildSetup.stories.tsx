import type { Meta, StoryObj } from '@storybook/nextjs-vite'
import { OnboardingNav } from '@/app/components/navigation/OnboardingNav'
import { setupExample, setupJob, sampleGuild } from './guild-setup.fixture'
import Dashboard from '@/app/(public)/onboarding/dashboard/OnboardingDashboardClient'
import type { OnboardingDashboardProps } from '@/app/(public)/onboarding/dashboard/onboarding-dashboard-types'

const meta: Meta = {
  title: 'UI/Guild setup',
  parameters: {
    layout: 'fullscreen',
    nextjs: { navigation: { pathname: '/onboarding/dashboard' } }
  }
}
export default meta
type Story = StoryObj<typeof meta>

function example(
  initial: OnboardingDashboardProps,
  issue?: 'recover' | 'verify'
): Story {
  return {
    beforeEach: () => {
      const original = window.fetch
      let progress = initial.initialProgress
      let job = initial.initialJob
      let lookupFailed = issue === 'recover'
      let confirm = issue === 'verify'
      window.fetch = async (input, init) => {
        const { pathname } = new URL(
          input instanceof Request ? input.url : String(input),
          location.origin
        )
        if (!pathname.startsWith('/api/')) return original(input, init)
        if (pathname === '/api/onboarding/start') {
          const register =
            typeof init?.body === 'string' &&
            JSON.parse(init.body).guildMode === 'new_guild'
          progress = {
            ...progress,
            guild_mode: register ? 'new_guild' : 'existing_guild',
            role_intent: register ? 'leader' : 'member'
          }
          return Response.json({ progress })
        }
        if (pathname === '/api/onboarding/guild/start') {
          if (lookupFailed) {
            lookupFailed = false
            progress = {
              ...progress,
              guild_status: 'failed',
              guild_error_message: 'Check the guild code and try again.'
            }
            return Response.json(
              { error: progress.guild_error_message },
              { status: 404 }
            )
          }
          progress = {
            ...progress,
            ...sampleGuild,
            sync_status:
              progress.guild_mode === 'new_guild' ? 'pending' : 'not_required'
          }
          return Response.json({ progress })
        }
        if (pathname === '/api/onboarding/data-sync/start') {
          if (confirm) {
            confirm = false
            return Response.json(
              {
                error: {
                  code: 'GUILD_ATTESTATION_REQUIRED',
                  message: 'Confirm the guild key.'
                }
              },
              { status: 409 }
            )
          }
          progress = {
            ...progress,
            sync_status: 'syncing',
            sync_progress: 36,
            sync_records_synced: 230,
            sync_error_message: null
          }
          job = setupJob('processing')
          return Response.json({ progress, job }, { status: 202 })
        }
        if (pathname === '/api/onboarding/progress') {
          if (issue === 'recover' && !lookupFailed) {
            lookupFailed = true
            return Response.json({ progress })
          }
          if (issue === 'recover' && progress.guild_status === 'failed') {
            lookupFailed = false
            return Response.json({}, { status: 503 })
          }
          return Response.json({
            progress,
            job,
            guildAwaitingFirstClaim: initial.guildAwaitingFirstClaim ?? false,
            canSelfClaimSeat: initial.canSelfClaimSeat ?? false
          })
        }
        if (pathname === '/api/onboarding/leader/claim-seat')
          return Response.json(
            { error: { message: 'Check Player read access and try again.' } },
            { status: 400 }
          )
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
          <Dashboard {...initial} />
        </div>
      </main>
    )
  }
}
const leader = { guild_mode: 'new_guild', role_intent: 'leader' } as const
const synced = setupExample({
  ...sampleGuild,
  ...leader,
  sync_status: 'complete',
  sync_progress: 100,
  sync_records_synced: 1432
})
export const Member = example(setupExample())
export const Registration = example(
  setupExample({ ...leader, sync_status: 'pending' })
)
export const Retry = example(
  {
    ...setupExample({
      ...sampleGuild,
      ...leader,
      sync_status: 'failed',
      sync_progress: 27,
      sync_records_synced: 173,
      sync_error_message: 'The sync stopped before the roster was complete.'
    }),
    initialJob: setupJob('failed')
  },
  'verify'
)
export const FirstPlayer = example({
  ...synced,
  initialJob: setupJob('completed'),
  guildAwaitingFirstClaim: true,
  canSelfClaimSeat: true
})
export const AwaitingLeader = example({
  ...setupExample(sampleGuild),
  guildAwaitingFirstClaim: true,
  canSelfClaimSeat: false
})
export const Complete = example({
  ...setupExample({
    ...sampleGuild,
    profile_status: 'complete',
    player_name: 'ExamplePlayerWithLongDisplayName',
    guild_name:
      'Example ExpeditionaryCompanyWithAnUnusuallyLongUnbrokenGuildName'
  }),
  user: {
    ...synced.user,
    displayName: 'ExampleCommanderWithAnUnusuallyLongUnbrokenDisplayName'
  }
})
export const Recover = example(setupExample(), 'recover')

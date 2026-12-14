import type { Meta, StoryObj } from '@storybook/nextjs-vite'
import { fn } from 'storybook/test'
import { PublicNav } from '@/app/components/navigation/PublicNav'
import { OnboardingNav } from '@/app/components/navigation/OnboardingNav'
import { SetupEntry } from '@/app/(public)/onboarding/SetupEntry'
const meta: Meta = {
  title: 'UI/Setup entry',
  parameters: {
    layout: 'fullscreen',
    nextjs: { navigation: { pathname: '/onboarding/guild' } }
  }
}
export default meta
type Story = StoryObj<typeof meta>
function guide(kind: 'guild' | 'cluster', signedIn: boolean): Story {
  const leave = fn()
  return {
    render: () => (
      <main id="main-content">
        {signedIn ? <OnboardingNav onLogout={leave} /> : <PublicNav />}
        <div className="mx-auto max-w-6xl px-4 py-4 sm:px-6 sm:py-6 lg:px-8">
          <SetupEntry kind={kind} signedIn={signedIn} />
        </div>
      </main>
    )
  }
}
export const Guild = guide('guild', false)
export const Cluster = guide('cluster', false)
export const SignedGuild = guide('guild', true)
export const SignedCluster = guide('cluster', true)

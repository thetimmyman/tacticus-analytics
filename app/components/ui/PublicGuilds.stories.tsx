import type { Meta, StoryObj } from '@storybook/nextjs-vite'
import ExploreContent from '@/app/(public)/explore/ExploreContent'
import { PublicNav } from '@/app/components/navigation/PublicNav'
import { resetPublicDirectory } from '../../../.storybook/fixtures/public-guilds'

const meta: Meta = {
  title: 'UI/Public Guilds',
  parameters: {
    layout: 'fullscreen',
    nextjs: { navigation: { pathname: '/explore' } }
  },
  beforeEach: () => resetPublicDirectory(),
  render: () => (
    <main id="main-content">
      <PublicNav />
      <div className="mx-auto w-full max-w-7xl px-3 py-3 sm:px-6 sm:py-5 lg:px-8">
        <ExploreContent />
      </div>
    </main>
  )
}
export default meta
type Story = StoryObj<typeof meta>
export const Directory: Story = {}
export const Long: Story = {}
export const Empty: Story = {}
export const Interrupted: Story = {}
export const TierRetry: Story = {}
export const Changed: Story = {}
export const Mixed: Story = {}
export const Reload: Story = {}

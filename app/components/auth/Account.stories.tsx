import type { Meta, StoryObj } from '@storybook/nextjs-vite'
import { RadixTooltipProvider } from '@tacticus/ui-kit/radix-tooltip'
import AuthPage from '@/app/(auth)/auth/ClientPage'
import ForgotPassword from '@/app/(auth)/auth/forgot-password/ClientPage'
import ClaimPage from '@/app/(public)/onboarding/claim/ClientPage'
import OnboardingChoice from '@/app/(public)/onboarding/ClientPage'
import LoginForm from './LoginForm'

const meta: Meta = {
  title: 'Auth/Account',
  parameters: { layout: 'fullscreen', nextjs: { appDirectory: true } },
  decorators: [
    (Story) => (
      <RadixTooltipProvider>
        <Story />
      </RadixTooltipProvider>
    )
  ]
}
export default meta
type Story = StoryObj

export const SignIn: Story = { render: () => <LoginForm /> }
export const SwitchForm: Story = { render: () => <AuthPage /> }
export const Recovery: Story = { render: () => <ForgotPassword /> }
export const GuildSetup: Story = {
  render: () => (
    <div className="mx-auto max-w-6xl px-4 py-4 sm:px-6 sm:py-6 lg:px-8">
      <OnboardingChoice userId="example-member" />
    </div>
  )
}

export const Invite: Story = {
  render: () => (
    <div className="p-4">
      <ClaimPage />
    </div>
  )
}

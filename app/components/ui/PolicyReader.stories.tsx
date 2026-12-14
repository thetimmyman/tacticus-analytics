import type { Meta, StoryObj } from '@storybook/nextjs-vite'
import type { ReactNode } from 'react'
import { PublicNav } from '@/app/components/navigation/PublicNav'
import { PrivacyPolicy } from '@/app/(public)/_policies/PrivacyPolicy'
import { PrivacyRights } from '@/app/(public)/_policies/PrivacyRights'
import { DoNotSell } from '@/app/(public)/_policies/DoNotSell'
import { Terms } from '@/app/(public)/_policies/Terms'

const meta: Meta = {
  title: 'UI/Policy reader',
  parameters: {
    layout: 'fullscreen',
    nextjs: { navigation: { pathname: '/privacy' } }
  }
}
export default meta
type Story = StoryObj<typeof meta>
function page(body: ReactNode): Story {
  return {
    render: () => (
      <main id="main-content">
        <PublicNav />
        {body}
      </main>
    )
  }
}
const example = 'privacy-questions-for-the-community@example.invalid'
export const Privacy = page(<PrivacyPolicy email={example} />)
export const Rights = page(<PrivacyRights email={example} />)
export const California = page(<DoNotSell />)
export const Agreement = page(<Terms />)

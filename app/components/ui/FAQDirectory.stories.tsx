import type { Meta, StoryObj } from '@storybook/nextjs-vite'
import { PublicNav } from '@/app/components/navigation/PublicNav'
import FAQDirectory from '@/app/(public)/faq/FAQDirectory'

const meta: Meta = {
  title: 'UI/FAQ directory',
  parameters: {
    layout: 'fullscreen',
    nextjs: { navigation: { pathname: '/faq' } }
  },
  render: () => (
    <main id="main-content">
      <PublicNav />
      <FAQDirectory />
    </main>
  )
}
export default meta
export const Questions: StoryObj<typeof meta> = {}

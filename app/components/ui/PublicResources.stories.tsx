import type { Meta, StoryObj } from '@storybook/nextjs-vite'
import Footer from '@/app/components/Footer'
import { PublicNav } from '@/app/components/navigation/PublicNav'
import { HeroCTA } from '@/app/components/homepage/HeroCTA'

const meta: Meta = {
  title: 'UI/Public resources',
  parameters: {
    layout: 'fullscreen',
    nextjs: { navigation: { pathname: '/' } }
  },
  render: () => (
    <>
      <main id="main-content" tabIndex={-1}>
        <PublicNav />
        <HeroCTA />
      </main>
      <Footer />
    </>
  )
}
export default meta
type Story = StoryObj<typeof meta>

export const Welcome: Story = {}
export const Minimal: Story = {
  render: () => <Footer variant="minimal" />
}

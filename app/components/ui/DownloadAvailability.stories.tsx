import type { Meta, StoryObj } from '@storybook/nextjs-vite'
import { DownloadsUnavailable } from '@/app/downloads/DownloadsUnavailable'

const meta: Meta<typeof DownloadsUnavailable> = {
  title: 'UI/Download availability',
  component: DownloadsUnavailable,
  parameters: {
    layout: 'fullscreen',
    nextjs: { navigation: { pathname: '/downloads' } }
  }
}
export default meta
type Story = StoryObj<typeof meta>
export const Disabled: Story = { args: { status: 'disabled' } }
export const Unavailable: Story = { args: { status: 'unavailable' } }

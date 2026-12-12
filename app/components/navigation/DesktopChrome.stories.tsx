import type { Meta, StoryObj } from '@storybook/nextjs-vite'
import { ExampleShell } from '../../../.storybook/fixtures/ExampleShell'
import { DesktopChrome } from './DesktopChrome'

const meta: Meta<typeof DesktopChrome> = {
  id: 'navigation-desktop-chrome',
  title: 'Navigation/DesktopChrome',
  component: DesktopChrome,
  parameters: { layout: 'fullscreen' }
}
export default meta
type Story = StoryObj<typeof meta>

export const Member: Story = {
  render: () => <ExampleShell role="member" />
}
export const Officer: Story = {
  render: () => <ExampleShell role="officer" />,
  parameters: { nextjs: { navigation: { pathname: '/wars/lineups/offense' } } }
}
export const InactiveAccount: Story = {
  render: () => <ExampleShell role="member" inactive />
}

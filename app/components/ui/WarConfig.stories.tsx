import { RadixTooltipProvider } from '@tacticus/ui-kit/radix-tooltip'
import type { Meta, StoryObj } from '@storybook/nextjs-vite'
import ConfigClient from '@/app/(dashboard)/wars/config/ConfigClient'
import { ExampleShell } from '../../../.storybook/fixtures/ExampleShell'
import {
  configScene,
  configRead,
  resetConfigExample
} from '../../../.storybook/fixtures/war-config'
const meta: Meta = {
  title: 'UI/War Config',
  parameters: {
    layout: 'fullscreen',
    nextjs: {
      navigation: { pathname: '/wars/config', query: { season: '112' } }
    }
  },
  beforeEach: () => {
    resetConfigExample()
    const original = window.fetch
    window.fetch = async (input, init) => {
      const url = new URL(
        input instanceof Request ? input.url : String(input),
        location.origin
      )
      return url.pathname.startsWith('/api/')
        ? configRead(url, init)
        : original(input, init)
    }
    return () => {
      window.fetch = original
    }
  },
  render: () => {
    const role = configScene() === 'member' ? 'member' : 'officer'
    return (
      <ExampleShell role={role}>
        <RadixTooltipProvider>
          <ConfigClient
            userId={'example-' + role + '-user'}
            guildCode={configScene() === 'unguilded' ? '' : 'EXAMPLE'}
            userRole={role}
          />
        </RadixTooltipProvider>
      </ExampleShell>
    )
  }
}
export default meta
type Story = StoryObj<typeof meta>
export const Active: Story = {}
export const NewGuild: Story = {}
export const Retry: Story = {}
export const Pending: Story = {}
export const SaveError: Story = {}
export const Conflict: Story = {}
export const Member: Story = {}
export const Unguilded: Story = {}

export const FullTeams: Story = {}
export const EmptyTeams: Story = {}
export const TeamError: Story = {}
export const TeamPending: Story = {}
export const TeamSaveError: Story = {}
export const TeamConflict: Story = {}
export const DeleteError: Story = {}
export const NoRoster: Story = {}
export const RosterError: Story = {}
export const OldHero: Story = {}

export const PartialImport: Story = {}
export const ImportError: Story = {}
export const ImportPending: Story = {}
export const Override: Story = {}
export const ArchiveOnly: Story = {}
export const ExportEmpty: Story = {}
export const ExportError: Story = {}

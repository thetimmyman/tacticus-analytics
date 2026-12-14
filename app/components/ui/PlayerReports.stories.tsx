import type { Meta, StoryObj } from '@storybook/nextjs-vite'
import { ExampleShell } from '../../../.storybook/fixtures/ExampleShell'
import {
  reportLaps,
  reportNames,
  reportResponse
} from '../../../.storybook/fixtures/player-reports'
import { PlayerStatsPage } from '@/app/components/playerstats/PlayerStatsPage'
import { RadixTooltipProvider } from '@tacticus/ui-kit/radix-tooltip'
import { queryKeys } from '@/app/lib/hooks/queries'

const meta: Meta = {
  title: 'UI/Player reports',
  parameters: {
    layout: 'fullscreen',
    nextjs: {
      navigation: { pathname: '/player-stats', query: { season: '112' } }
    }
  },
  beforeEach: ({ id }) => {
    const original = window.fetch
    window.fetch = async (input, init) => {
      const url = new URL(
        input instanceof Request ? input.url : String(input),
        location.origin
      )
      if (url.pathname.startsWith('/api/')) {
        if (
          (init?.method ??
            (input instanceof Request ? input.method : 'GET')) !== 'GET'
        )
          return new Response(null, { status: 405 })
        return reportResponse(id, url)
      }
      return original(input, init)
    }
    return () => {
      window.fetch = original
    }
  },
  render: (_, context) => {
    const compare = context.id.endsWith('--comparison')
    const namesakes = context.id.endsWith('--namesakes')
    const officer = context.id.endsWith('--lookup') || compare || namesakes
    const role = namesakes ? 'leader' : officer ? 'officer' : 'member'
    const guild = 'EXAMPLE'
    const season = '112'
    return (
      <ExampleShell
        role={role}
        seed={(client) => {
          if (!context.id.endsWith('--lap-failure')) {
            for (const name of reportNames)
              client.setQueryData(
                queryKeys.playerDamageByBossLoop(guild, season, name),
                {
                  detailedData: context.id.endsWith('--empty')
                    ? []
                    : reportLaps(name)
                }
              )
          }
          client.setQueryData(queryKeys.damageByBossLoop(guild, season), {
            detailedData: reportNames.flatMap(reportLaps)
          })
        }}
      >
        <RadixTooltipProvider>
          <PlayerStatsPage
            userRole={role}
            userGuild={compare ? 'OTHER' : guild}
            userGuildName={compare ? 'Example League' : 'Example Alliance'}
            initialGuildCode={compare ? guild : undefined}
            initialPlayerName={compare ? 'Example Cedar' : undefined}
            userDisplayName="Example Atlas"
            clusterCode={context.id.endsWith('--guild-only') ? '' : 'EX'}
            selectedSeason={season}
            enableSearch={officer}
          />
        </RadixTooltipProvider>
      </ExampleShell>
    )
  }
}
export default meta
type Story = StoryObj<typeof meta>
export const Member: Story = {}
export const Lookup: Story = {
  parameters: {
    nextjs: { navigation: { pathname: '/guild-ops/player-lookup' } }
  }
}
export const Namesakes: Story = { parameters: Lookup.parameters }
export const Comparison: Story = { parameters: Lookup.parameters }
export const Partial: Story = {}
export const LapFailure: Story = {}
export const GuildOnly: Story = {}
export const Interrupted: Story = {}
export const Empty: Story = {}

export const Gaps: Story = {}
export const FirstSeason: Story = {}
export const Restricted: Story = {}

export const Preferences: Story = {}

export const MeasuredTie: Story = {}

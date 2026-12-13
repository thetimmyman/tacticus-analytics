import type { Meta, StoryObj } from '@storybook/nextjs-vite'
import { RadixTooltipProvider } from '@tacticus/ui-kit/radix-tooltip'
import { ExampleShell } from '../../../.storybook/fixtures/ExampleShell'
import { combinationsApi } from '../../../.storybook/fixtures/war-combinations'
import WarCombinations from '@/app/(dashboard)/wars/_components/WarCombinations'
import AttackerPerformancePage from '@/app/(dashboard)/wars/performance/attackers/ClientPage'
import DefenderPerformancePage from '@/app/(dashboard)/wars/performance/defenders/ClientPage'

const meta: Meta = {
  title: 'UI/War Combinations',
  parameters: { layout: 'fullscreen' },
  beforeEach: () => {
    const original = window.fetch
    const mock = combinationsApi()
    window.fetch = async (input, init) => {
      const url = new URL(
        input instanceof Request ? input.url : String(input),
        location.origin
      )
      if (url.pathname.startsWith('/api/wars/analytics/')) return mock(url)
      if (url.pathname.startsWith('/api/')) return Response.json({})
      return original(input, init)
    }
    return () => {
      window.fetch = original
    }
  }
}
export default meta
type Story = StoryObj<typeof meta>

function view(
  side: 'offense' | 'defense',
  section: 'heroes' | 'lineups' | 'cores' = 'lineups'
): Story {
  const path =
    section === 'heroes'
      ? 'lineups/' + (side === 'offense' ? 'attackers' : 'defenders')
      : section + '/' + side
  return {
    parameters: {
      nextjs: {
        navigation: { pathname: '/wars/' + path, query: { season: '112' } }
      }
    },
    render: () => (
      <ExampleShell role="member">
        <RadixTooltipProvider>
          {section === 'heroes' ? (
            side === 'offense' ? (
              <AttackerPerformancePage guildCode="EXAMPLE" />
            ) : (
              <DefenderPerformancePage guildCode="EXAMPLE" />
            )
          ) : (
            <WarCombinations side={side} size={section === 'lineups' ? 5 : 3} />
          )}
        </RadixTooltipProvider>
      </ExampleShell>
    )
  }
}

export const Offense = view('offense')
export const Defense = view('defense')
export const Capped = view('offense')
export const Empty = view('offense')
export const Single = view('defense')
export const Pending = view('offense')
export const Unknown = view('offense')
export const Retry = view('defense')
export const Trio = view('offense', 'cores')
export const DefenseCores = view('defense', 'cores')
export const CoreRetry = view('defense', 'cores')
export const CorePending = view('offense', 'cores')
export const Attackers = view('offense', 'heroes')
export const Defenders = view('defense', 'heroes')
export const HeroesPending = view('offense', 'heroes')
export const HeroesRetry = view('defense', 'heroes')
export const NoHeroes = view('defense', 'heroes')

export const NoGuild: Story = {
  parameters: {
    nextjs: {
      navigation: {
        pathname: '/wars/lineups/defenders',
        query: { season: '112' }
      }
    }
  },
  render: () => (
    <ExampleShell role="member">
      <RadixTooltipProvider>
        <DefenderPerformancePage guildCode={null} />
      </RadixTooltipProvider>
    </ExampleShell>
  )
}

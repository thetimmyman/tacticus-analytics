import { useEffect, useState } from 'react'
import type { Meta, StoryObj } from '@storybook/nextjs-vite'
import { RadixTooltipProvider } from '@tacticus/ui-kit/radix-tooltip'
import { BossEasterEggProvider } from '../seasonal'
import { ExampleShell } from '../../../.storybook/fixtures/ExampleShell'
import {
  bossScene,
  exampleTargets,
  resetBossReport
} from '../../../.storybook/fixtures/boss-performance'
import { BossReportView } from '../boss-performance/BossPerformanceContainer'

const meta: Meta = {
  title: 'UI/Boss performance',
  parameters: {
    layout: 'fullscreen',
    nextjs: { navigation: { pathname: '/boss', query: { season: '112' } } }
  },
  beforeEach: () => {
    resetBossReport()
    let attempts = 0
    const original = window.fetch
    window.fetch = async (input, init) => {
      const url = new URL(
        input instanceof Request ? input.url : String(input),
        location.origin
      )
      if (url.pathname.startsWith('/api/')) {
        if (url.pathname === '/api/boss/token-performance') {
          if (bossScene() === 'retry-targets' && ++attempts <= 2)
            return Response.json({}, { status: 503 })
          return Response.json(
            exampleTargets(url.searchParams.get('level') ?? '')
          )
        }
        if (url.pathname === '/api/features/stages')
          return Response.json({ boss_playbooks: 'public' })
        if (url.pathname.startsWith('/api/playbooks/'))
          return Response.json({}, { status: 403 })
        return Response.json({})
      }
      return original(input, init)
    }
    return () => {
      window.fetch = original
    }
  }
}
export default meta
type Story = StoryObj<typeof meta>

function Example({
  start = '',
  officer = false
}: {
  start?: string
  officer?: boolean
}) {
  const [search, setSearch] = useState(start)
  useEffect(() => {
    const back = () => setSearch(location.hash.slice(1) || start)
    window.addEventListener('popstate', back)
    return () => window.removeEventListener('popstate', back)
  }, [start])
  function navigate(query: string, replace: boolean) {
    if (replace) history.replaceState(null, '', '#' + query)
    else history.pushState(null, '', '#' + query)
    setSearch(query)
  }
  return (
    <ExampleShell role={officer ? 'officer' : 'member'}>
      <RadixTooltipProvider>
        <BossEasterEggProvider>
          <BossReportView
            scope={{
              selectedGuild: 'EXAMPLE',
              selectedSeason: '112',
              clusterCode: 'EXAMPLE-GROUP',
              guildLabel: 'Example Vanguard'
            }}
            search={search}
            navigate={navigate}
          />
        </BossEasterEggProvider>
      </RadixTooltipProvider>
    </ExampleShell>
  )
}

export const RetryTargets: Story = {
  render: () => <Example start="level=L3&report=targets" />
}
export const PrimeLink: Story = {
  render: () => <Example start="boss=Example+Sentinel" />
}
export const Current: Story = { render: () => <Example /> }
export const Earlier: Story = { render: () => <Example start="level=L1" /> }
export const Repeated: Story = {
  render: () => <Example start="boss=Mortarion" />
}
export const Linked: Story = {
  render: () => <Example start="boss=Belisarius+Cawl" />
}
export const Slow: Story = { render: () => <Example start="level=L3" /> }
export const Officer: Story = {
  render: () => <Example officer start="level=L3" />
}
export const Unscored: Story = { render: () => <Example start="level=M2" /> }
export const PrimeOnly: Story = {
  render: () => <Example start="level=M3&report=primes" />
}
export const NoMatch: Story = {
  render: () => <Example start="boss=ExampleMissing" />
}
export const RetryStages: Story = { render: () => <Example start="level=L3" /> }
export const RetryReport: Story = { render: () => <Example start="level=L3" /> }
export const Empty: Story = { render: () => <Example /> }
export const Missing: Story = { render: () => <Example /> }

export const Trends: Story = {
  render: () => <Example start="level=L3&report=trends" />
}
export const EarlierLaps: Story = {
  render: () => <Example start="level=E3&report=trends" />
}
export const Mismatch: Story = {
  render: () => <Example start="level=L3&report=trends" />
}
export const RetryTrends: Story = {
  render: () => <Example start="level=L3&report=trends" />
}

export const Battles: Story = {
  render: () => <Example officer start="level=L3&report=battles" />
}
export const LapBattles: Story = {
  render: () => <Example start="level=L3&report=battles&lap=5" />
}
export const MissingLap: Story = {
  render: () => <Example start="level=L3&report=battles&lap=4" />
}
export const RetryLog: Story = {
  render: () => <Example start="level=L3&report=battles" />
}
export const PartialLog: Story = {
  render: () => <Example start="level=L3&report=battles" />
}

import type { Meta, StoryObj } from '@storybook/nextjs-vite'
import { useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import { AppRouterContext } from 'next/dist/shared/lib/app-router-context.shared-runtime.js'
import { SearchParamsContext } from 'next/dist/shared/lib/hooks-client-context.shared-runtime.js'
import { MetaAtlasClient } from '@/app/(dashboard)/meta-atlas/MetaAtlasClient'
import { HeroCatalog } from '@/app/lib/catalogs/heroes'
import { BossCatalog } from '@/app/lib/catalogs/bosses'
import { ExampleShell } from '../../../.storybook/fixtures/ExampleShell'
import { replayHeroes } from '../../../.storybook/fixtures/replay-library'
import { atlasResponse } from '../../../.storybook/fixtures/meta-atlas'

const meta: Meta = {
  title: 'UI/Meta Atlas',
  parameters: {
    layout: 'fullscreen',
    nextjs: { navigation: { pathname: '/meta-atlas' } }
  },
  beforeEach: () => {
    const original = window.fetch
    const calls = new Map<string, number>()
    window.fetch = async (input, init) => {
      const url = new URL(
        input instanceof Request ? input.url : String(input),
        location.origin
      )
      if (url.pathname.startsWith('/api/')) {
        const scene =
          new URLSearchParams(location.search).get('id')?.split('--')[1] ??
          'overview'
        const attempt = (calls.get(url.pathname) ?? 0) + 1
        calls.set(url.pathname, attempt)
        performance.mark('atlas-example:' + url.pathname)
        return atlasResponse(scene, url, init, attempt)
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

// Model the App Router committing the replacement URL within the preview.
function Example({
  selection = '',
  guild = true
}: {
  selection?: string
  guild?: boolean
}) {
  const router = useRouter()
  const [search, setSearch] = useState(() => new URLSearchParams(selection))
  const previewRouter = useMemo(
    () => ({
      ...router,
      replace: (href: string) => {
        setSearch(new URL(href, location.origin).searchParams)
      }
    }),
    [router]
  )
  return (
    <AppRouterContext.Provider value={previewRouter}>
      <SearchParamsContext.Provider value={search}>
        <ExampleShell
          role="member"
          seed={(client) => {
            client.setQueryData(
              ['hero-catalog'],
              new HeroCatalog([
                ...replayHeroes.getAll(),
                ...[
                  ['Biovore', 'tyranBiovore'],
                  ['Forgefiend', 'blackForgefiend']
                ].map(([name, image]) => ({
                  displayName: name!,
                  unitId: image!,
                  engineId: image!,
                  faction: 'Example',
                  traits: [],
                  category: 'mow' as const,
                  iconUrl: '/images/portraits/' + image + '.webp'
                }))
              ])
            )
            client.setQueryData(
              ['boss-catalog'],
              new BossCatalog({ bosses: [], mappings: [] })
            )
          }}
        >
          <MetaAtlasClient
            guildCode={guild ? 'EXAMPLE' : ''}
            userDisplayName="Example Vanguard"
          />
        </ExampleShell>
      </SearchParamsContext.Provider>
    </AppRouterContext.Provider>
  )
}

export const Overview: Story = { render: () => <Example /> }
export const Archive: Story = {
  render: () => <Example selection="season=111&rarity=L2&tab=top-teams" />
}
export const NoGuild: Story = {
  render: () => <Example selection="tab=my-guild" guild={false} />
}
export const Empty: Story = { render: () => <Example /> }
export const Loading: Story = { render: () => <Example /> }
export const Slow: Story = { render: () => <Example /> }
export const RetryTeams: Story = { render: () => <Example /> }
export const RetrySeasons: Story = { render: () => <Example /> }
export const NoSeasons: Story = { render: () => <Example /> }
export const NoMatches: Story = {
  render: () => <Example selection="rarity=M2&teams=Custodes" />
}

export const Trends: Story = {
  render: () => <Example selection="tab=trends" />
}
export const StageTrends: Story = {
  render: () => (
    <Example selection="tab=trends&season=111&trendStage=L2&rarity=L1" />
  )
}
export const EmptyTrends: Story = {
  render: () => <Example selection="tab=trends" />
}
export const RetryTrends: Story = {
  render: () => <Example selection="tab=trends" />
}
export const PartialTrends: Story = {
  render: () => <Example selection="tab=trends" />
}
export const SlowTrends: Story = {
  render: () => <Example selection="tab=trends" />
}

export const TeamIdeas: Story = {
  render: () => <Example selection="tab=team-ideas" />
}
export const NoRoster: Story = {
  render: () => <Example selection="tab=team-ideas" />
}
export const RetryRoster: Story = {
  render: () => <Example selection="tab=team-ideas" />
}
export const NoHistory: Story = {
  render: () => <Example selection="tab=team-ideas" />
}
export const SlowHistory: Story = {
  render: () => <Example selection="tab=team-ideas" />
}
export const RetryHistory: Story = {
  render: () => <Example selection="tab=team-ideas" />
}
export const RetryPriorities: Story = {
  render: () => <Example selection="tab=team-ideas" />
}
export const PartialPlan: Story = {
  render: () => <Example selection="tab=team-ideas" />
}
export const NoAbilities: Story = {
  render: () => <Example selection="tab=team-ideas" />
}
export const UpgradePlan: Story = {
  render: () => <Example selection="tab=team-ideas&rarity=M3" />
}
export const NoPlan: Story = {
  render: () => <Example selection="tab=team-ideas" />
}
export const MissingFloor: Story = {
  render: () => <Example selection="tab=team-ideas&rarity=M3" />
}
export const RetryFloor: Story = {
  render: () => <Example selection="tab=team-ideas&rarity=M3" />
}

export const SlowFloor: Story = {
  render: () => <Example selection="tab=team-ideas&rarity=M3" />
}
export const OfflineFloor: Story = {
  render: () => <Example selection="tab=team-ideas&rarity=M3" />
}

export const Benchmarks: Story = {
  render: () => <Example selection="tab=your-gaps" />
}
export const SlowBenchmarks: Story = {
  render: () => <Example selection="tab=your-gaps" />
}
export const RetryBenchmarks: Story = {
  render: () => <Example selection="tab=your-gaps" />
}
export const RestrictedBenchmarks: Story = {
  render: () => <Example selection="tab=your-gaps" />
}
export const IndependentBenchmarks: Story = {
  render: () => <Example selection="tab=your-gaps" guild={false} />
}

export const GuildResults: Story = {
  render: () => <Example selection="tab=my-guild" />
}
export const EmptyGuild: Story = {
  render: () => <Example selection="tab=my-guild" />
}
export const RetryGuild: Story = {
  render: () => <Example selection="tab=my-guild" />
}
export const SlowGuild: Story = {
  render: () => <Example selection="tab=my-guild" />
}
export const RestrictedGuild: Story = {
  render: () => <Example selection="tab=my-guild" />
}
export const PartialGuild: Story = {
  render: () => <Example selection="tab=my-guild" />
}

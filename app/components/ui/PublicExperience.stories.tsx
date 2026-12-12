import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { useState } from 'react'
import { FinalCTA } from '@/app/components/homepage/FinalCTA'
import { LiveStatsSection } from '@/app/components/homepage/LiveStatsSection'
import { GlobalLeaderboard } from '@/app/components/homepage/GlobalLeaderboard'
import type { Meta, StoryObj } from '@storybook/nextjs-vite'
import { PublicNav } from '@/app/components/navigation/PublicNav'
import { FeatureHighlights } from '@/app/components/homepage/FeatureHighlights'
import { HeroCTA } from '@/app/components/homepage/HeroCTA'

const meta: Meta = {
  title: 'UI/Public experience',
  parameters: { layout: 'fullscreen' }
}

export default meta
type Story = StoryObj

function ExamplePage() {
  const [client] = useState(() => {
    const store = new QueryClient({
      defaultOptions: { queries: { retry: false, refetchOnWindowFocus: false } }
    })
    store.setQueryData(
      ['global_leaderboard'],
      [
        'Example player one',
        'Example player two',
        'Example Vanguard with a very long display name'
      ].map((name, index) => ({
        display_name: name,
        guild_display_name: 'Example guild',
        cluster_display_name: 'Example Alliance',
        total_damage: [11500000, 9700000, 8600000][index],
        avg_damage: [460000, 485000, 430000][index],
        battle_count: [25, 20, 20][index],
        is_obfuscated: index === 2
      }))
    )
    return store
  })
  return (
    <QueryClientProvider client={client}>
      <PublicNav />
      <HeroCTA />
      <LiveStatsSection
        initialStats={{
          activePlayers: 1500,
          battlesTracked: 830000,
          guilds: 68,
          totalDamage: 2100000000
        }}
      />
      <FeatureHighlights />
      <div className="mx-auto max-w-7xl px-4 pb-7 sm:px-6 lg:px-8">
        <GlobalLeaderboard />
      </div>
      <FinalCTA />
    </QueryClientProvider>
  )
}

export const Welcome: Story = {
  render: () => <ExamplePage />
}

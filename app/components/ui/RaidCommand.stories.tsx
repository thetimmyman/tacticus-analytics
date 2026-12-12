import type { Meta, StoryObj } from '@storybook/nextjs-vite'
import type { QueryClient } from '@tanstack/react-query'
import { ExampleShell } from '../../../.storybook/fixtures/ExampleShell'
import DashboardSummary from '@/app/components/DashboardSummary'
import { bossQueryKeys, queryKeys } from '@/app/lib/hooks/queries'
import { RadixTooltipProvider } from '@tacticus/ui-kit/radix-tooltip'

const guild = 'EXAMPLE'
const season = '112'
const targets = [
  ['Magnus', 'Legendary', 0, 0, 384000],
  ['Mortarion', 'Legendary', 1, 0, 296000],
  ['Ghazghkull', 'Legendary', 2, 0, 572000],
  ['Avatar of Khaine', 'Mythic', 0, 0, 421000],
  ['Szarekh', 'Mythic', 1, 0, 314000],
  ['Example prime', 'Legendary', 0, 1, 207000],
  ['Example guard', 'Mythic', 0, 2, 286000]
] as const

// Damage, token totals and per-target results come from the same invented hits.
function seed(client: QueryClient, empty: boolean) {
  const loops = empty ? [] : [0, 1, 2, 3]
  const hits = loops.flatMap((loop) =>
    targets.flatMap(([bossName, rarity, set, encounterId, damage], idx) => {
      if (loop === 3 && idx > 1) return []
      const hitCount = 9 + ((loop * 7 + idx * 3) % 18)
      const avgDamage = damage + loop * 11000 - ((loop + idx) % 3) * 17000
      return [
        {
          loop,
          bossName,
          Name: bossName,
          rarity,
          set,
          encounterId,
          tier: set + 1,
          avgDamage,
          maxDamage: avgDamage + 210000,
          totalDamage: avgDamage * hitCount,
          hitCount,
          isPrime: encounterId !== 0,
          maxHp: 12000000
        }
      ]
    })
  )
  const stage = (rarity: string, set: number, name: string) =>
    rarity.slice(0, 1) + (set + 1) + ' ' + name
  const bosses = targets.map(([name, rarity, set]) => stage(rarity, set, name))
  const sum = (rows: typeof hits) =>
    rows.reduce((n, row) => n + row.hitCount, 0)
  client.setQueryData(
    bossQueryKeys.totalDamage(guild, season),
    hits.reduce((n, row) => n + row.totalDamage, 0)
  )
  client.setQueryData(bossQueryKeys.maxLoop(guild, season), 3)
  client.setQueryData(queryKeys.damageByBossLoop(guild, season), {
    data: loops.map((loop) => ({
      loop,
      ...Object.fromEntries(
        hits
          .filter((row) => row.loop === loop)
          .map((row) => [
            stage(row.rarity, row.set, row.bossName),
            row.avgDamage
          ])
      )
    })),
    bosses,
    detailedData: hits.map((hit) => ({
      ...hit,
      bossName: stage(hit.rarity, hit.set, hit.bossName)
    }))
  })
  client.setQueryData(
    bossQueryKeys.guildVsClusterBossPerformance(guild, season),
    []
  )
  client.setQueryData(
    bossQueryKeys.guildVsClusterPrimePerformance(guild, season),
    []
  )
  client.setQueryData(
    queryKeys.bossDifficultyAnalysis(guild, season, ['Legendary', 'Mythic']),
    []
  )
  for (const rarities of [
    ['Legendary', 'Mythic'],
    ['Mythic', 'Legendary'],
    ['Legendary'],
    ['Mythic']
  ]) {
    const all = hits.filter((row) => rarities.includes(row.rarity))
    const metrics = targets.flatMap(([name]) => {
      const rows = all.filter((row) => row.bossName === name)
      if (!rows[0]) return []
      const totalDamage = rows.reduce((n, row) => n + row.totalDamage, 0)
      return [
        {
          ...rows[0],
          totalDamage,
          hitCount: sum(rows),
          avgDamage: totalDamage / sum(rows),
          maxDamage: Math.max(...rows.map((row) => row.maxDamage))
        }
      ]
    })
    const tokens = Object.fromEntries(
      loops.map((loop) => {
        const rows = all.filter((row) => row.loop === loop)
        return [
          loop,
          {
            bosses: sum(rows.filter((row) => !row.isPrime)),
            primes: sum(rows.filter((row) => row.isPrime)),
            rarities,
            displayLoop: loop
          }
        ]
      })
    )
    const sets = Object.fromEntries(
      loops.map((loop) => {
        const rows = all.filter((row) => row.loop === loop)
        const levels: Record<string, number> = {}
        for (const row of rows) {
          const key = row.rarity.slice(0, 1) + (row.set + 1)
          levels[key] = (levels[key] ?? 0) + row.hitCount
        }
        return [loop, { ...levels, total: sum(rows) }]
      })
    )
    client.setQueryData(
      [...bossQueryKeys.bossPerformanceMetrics(guild, season), rarities],
      metrics
    )
    client.setQueryData(
      [...queryKeys.tokenUsageByLoop(guild, season), rarities],
      tokens
    )
    client.setQueryData(
      [...queryKeys.tokenUsageByLoopAndSet(guild, season), rarities],
      sets
    )
  }
}

const meta: Meta = {
  title: 'UI/Raid command',
  parameters: {
    layout: 'fullscreen',
    nextjs: { navigation: { pathname: '/dashboard', query: { season } } }
  },
  beforeEach: ({ id }) => {
    const original = window.fetch
    window.fetch = async (input, init) => {
      const path = new URL(
        input instanceof Request ? input.url : String(input),
        location.origin
      ).pathname
      if (path === '/api/health' && !id.endsWith('--interrupted'))
        return Response.json({ status: 'healthy' })
      if (path.startsWith('/api/'))
        return Response.json(
          { error: 'Unavailable in this example' },
          { status: 503 }
        )
      return original(input, init)
    }
    return () => {
      window.fetch = original
    }
  }
}
export default meta
type Story = StoryObj
function example(empty = false, past = false) {
  return (
    <ExampleShell role="member" seed={(store) => seed(store, empty)}>
      <RadixTooltipProvider>
        <DashboardSummary
          selectedGuild={guild}
          selectedSeason={season}
          hasCluster={false}
          isLatestSeason={!past}
        />
      </RadixTooltipProvider>
    </ExampleShell>
  )
}
export const Current: Story = { render: () => example() }
export const Past: Story = { render: () => example(false, true) }
export const Empty: Story = { render: () => example(true) }

export const Interrupted: Story = { render: () => example() }

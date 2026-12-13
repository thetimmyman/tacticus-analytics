import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, within } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import { PlayerOverview } from '@/app/components/playerstats/OverviewTab'
import type { PlayerStats } from '@/app/components/playerstats/types'

const rpc = vi.hoisted(() => vi.fn())
vi.mock('@/app/lib/db/client', () => ({ dbClient: () => ({ rpc }) }))

const bossTarget = 'FixtureBossOne_Legendary_2'
const attack = {
  damage: 800,
  tokens: 1,
  avgDamage: 800,
  biggestHit: 800,
  vsClusterAvg: 7,
  vsGuildAvg: 12,
  crashes: 0,
  sweeps: 0,
  oneShots: 0,
  totalTokens: 1,
  totalDamageWithSweeps: 800,
  avgDamageWithSweeps: 800,
  set: 2,
  rarity: 'Legendary'
}
const player: PlayerStats = {
  totalDamage: 800,
  avgDamagePerHit: 800,
  tokensUsed: 1,
  bombsUsed: 0,
  legendaryTokensUsed: 1,
  legendaryBombsUsed: 0,
  kills: 0,
  sweeps: 0,
  oneShots: 0,
  crashes: 0,
  vsClusterAvg: 7,
  vsGuildAvg: 12,
  bossStats: { [bossTarget]: attack },
  primeStats: {},
  historicalTokens: {},
  historicalPerformance: { '42': { vsGuild: 12, vsCluster: 7 } }
}

function openReport(playerStats = player) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } }
  })
  client.setQueryData(['season-timing', 42], { seasonStart: 1, seasonEnd: 2 })
  render(
    <QueryClientProvider client={client}>
      <PlayerOverview
        playerStats={playerStats}
        tokenAvailability={null}
        hasValidCluster
        selectedSeason="42"
        playerName="Sample"
        guildCode="red"
        userGuildCode="blue"
        userGuildName="Blue"
        guildName="Red"
      />
    </QueryClientProvider>
  )
  fireEvent.click(screen.getByRole('button', { name: 'Blue' }))
}

it('uses the same qualifying battle average as season history for the selected guild', async () => {
  // 900 and 1100 in full battles. A bomb of 20 and a finishing hit of 380
  // would lower the average to 600 and turn a below-average hit positive.
  rpc.mockImplementation(async (name: string) => {
    if (name === 'get_guild_boss_averages') {
      return {
        data: [
          {
            boss_name: 'FixtureBossOne',
            rarity: 'Legendary',
            set_num: 2,
            encounter_id: 0,
            avg_damage: 600,
            hit_count: 4
          }
        ]
      }
    }
    if (name === 'get_guild_boss_averages_batch') {
      return {
        data: [
          {
            season: '42',
            boss_key: bossTarget,
            avg_damage: 1000,
            total_damage: 2000,
            battle_count: 2
          }
        ]
      }
    }
    return { data: [] }
  })
  openReport()
  const table = within(screen.getByRole('table'))
  await table.findByRole('columnheader', { name: 'vs Blue' })
  expect(
    table.getByRole('columnheader', { name: 'Home Guild Rank' })
  ).toBeVisible()
  expect(table.getByText('-20%')).toBeVisible()
  expect(table.getByText('+7%')).toBeVisible()
  expect(screen.getByText('Avg Score').parentElement).toHaveTextContent('0.80')
  expect(rpc).toHaveBeenCalledWith('get_guild_boss_averages_batch', {
    p_guild_code: 'blue',
    p_seasons: ['42']
  })
  fireEvent.click(screen.getByRole('button', { name: 'Red' }))
  expect(table.getByText('+12%')).toBeVisible()
  expect(table.getByRole('columnheader', { name: 'Guild Rank' })).toBeVisible()
})

it('recomputes which finishes count and weights the overall score by scored hits', async () => {
  const prime = 'Sky_Guard_Mythic_0'
  rpc.mockImplementation(async (name: string) => ({
    data:
      name === 'get_guild_boss_averages_batch'
        ? [
            {
              season: '42',
              boss_key: bossTarget,
              avg_damage: 1000,
              total_damage: 3000,
              battle_count: 3
            },
            {
              season: '42',
              boss_key: prime,
              avg_damage: 500,
              total_damage: 1500,
              battle_count: 3
            }
          ]
        : []
  }))
  openReport({
    ...player,
    bossStats: {
      [bossTarget]: {
        ...attack,
        avgDamage: 850,
        sweeps: 1,
        totalTokens: 2,
        totalDamageWithSweeps: 1700,
        avgDamageWithSweeps: 850,
        biggestHit: 900
      }
    },
    primeStats: {
      [prime]: {
        ...attack,
        damage: 0,
        tokens: 0,
        avgDamage: 0,
        encounterId: 1,
        sweeps: 2,
        totalTokens: 2,
        avgDamageWithSweeps: 400,
        totalDamageWithSweeps: 800,
        biggestHit: 700,
        rarity: 'Mythic',
        set: 0
      }
    },
    historicalPerformance: {
      '42': {
        vsGuild: 12,
        vsCluster: 7,
        bossDetails: [
          {
            bossName: prime,
            battles: 0,
            vsGuild: 0,
            vsCluster: 7,
            sweepDamages: [100, 700]
          }
        ]
      }
    }
  })
  // The boss loses its 900 finish (-20%). The 700 prime finish now counts (+40%).
  await screen.findByRole('cell', { name: '-20%' })
  expect(screen.getByRole('cell', { name: '+40%' })).toBeVisible()
  expect(screen.getByRole('cell', { name: /Sky_Guard/ })).toBeVisible()
  expect(screen.getByText('Avg Score').parentElement).toHaveTextContent('1.10')
})

it('keeps a measured tie instead of substituting the home percentage', async () => {
  rpc.mockResolvedValue({
    data: [
      {
        season: '42',
        boss_key: bossTarget,
        avg_damage: 800,
        total_damage: 1600,
        battle_count: 2
      }
    ]
  })
  openReport()
  await screen.findByRole('cell', { name: '+0%' })
  expect(
    screen.getAllByText('vs Blue')[0]?.parentElement?.parentElement
  ).toHaveTextContent('+0%')
})

it('shows an unavailable standing when the guild has no scored hits on this target', async () => {
  rpc.mockResolvedValue({ data: [] })
  openReport()
  await screen.findByRole('cell', { name: 'N/A' })
  expect(
    screen.getAllByText('vs Blue')[0]?.parentElement?.parentElement
  ).toHaveTextContent('—')
  expect(screen.getByText('Avg Score').parentElement).toHaveTextContent('--')
})

it('does not label home figures with the selected guild during loading or failure', async () => {
  let fail!: () => void
  const pending = new Promise((resolve) => {
    fail = () => resolve({ error: new Error('Unavailable') })
  })
  rpc.mockImplementation((name: string) =>
    name === 'get_guild_boss_averages_batch'
      ? pending
      : Promise.resolve({ data: [] })
  )
  openReport()
  await screen.findByText(/Loading averages/)
  expect(screen.getByRole('columnheader', { name: 'vs Red' })).toBeVisible()
  fail()
  await screen.findByRole('button', { name: 'Retry' })
  expect(screen.getByRole('columnheader', { name: 'vs Red' })).toBeVisible()
  expect(screen.getByRole('cell', { name: '+12%' })).toBeVisible()
  rpc.mockResolvedValue({
    data: [
      {
        season: '42',
        boss_key: bossTarget,
        avg_damage: 1000,
        battle_count: 2,
        total_damage: 2000
      }
    ]
  })
  fireEvent.click(screen.getByRole('button', { name: 'Retry' }))
  await screen.findByRole('columnheader', { name: 'vs Blue' })
  expect(screen.getByRole('cell', { name: '-20%' })).toBeVisible()
})

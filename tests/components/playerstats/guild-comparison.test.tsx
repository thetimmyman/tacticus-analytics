import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, within } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import { PlayerOverview } from '@/app/components/playerstats/OverviewTab'
import type { PlayerStats } from '@/app/components/playerstats/types'
import { displayScores } from '@/app/lib/player-stats/display-scores'
import type { SupabaseClient } from '@supabase/supabase-js'
import {
  createChainedMock,
  createSupabaseMock
} from '@/tests/helpers/supabase-mock'
import { fetchBossRankings } from '@/app/components/playerstats/hooks/data-fetchers/fetchBossRankings'

const rpc = vi.hoisted(() => vi.fn())
vi.mock('@/app/lib/db/client', () => ({ dbClient: () => ({ rpc }) }))

const bossTarget = 'FixtureBossOne_Legendary_2'
const attack = {
  guildRank: 3,
  totalPlayersOnBossGuild: 12,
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
  guildRanking: 3,
  totalPlayersInGuild: 18,
  clusterRanking: 41,
  totalPlayersInCluster: 130,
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
        playerId="sample"
        guildCode="red"
        userGuildCode="blue"
        userGuildName="Blue"
        guildName="Red"
      />
    </QueryClientProvider>
  )
  fireEvent.click(screen.getByRole('button', { name: /Your guild Blue/ }))
}

function score(
  user_id: string,
  weighted_vs_guild: number | null,
  season = '42'
) {
  return { user_id, weighted_vs_guild, season, battle_count: 1 }
}

const blueAverage = {
  season: '42',
  boss_key: bossTarget,
  avg_damage: 1000,
  total_damage: 3000,
  battle_count: 3
}

it('ranks against the selected season at full precision and returns to the recorded rank', async () => {
  rpc.mockImplementation(async (name: string) => ({
    data:
      name === 'get_guild_player_scores_batch'
        ? [
            score('north', -19.9),
            score('south', -20),
            score('east', -30),
            score('sample', 5),
            score('past', 12, '41'),
            score('inactive', null)
          ]
        : [blueAverage]
  }))
  openReport()
  const caption = await screen.findByText('projected vs 3 players')
  expect(caption.parentElement).toHaveTextContent('#2')
  expect(caption.parentElement?.parentElement).toHaveTextContent('vs Blue-20%')
  expect(screen.getByText('#41')).toBeVisible()
  expect(rpc).toHaveBeenCalledWith('get_guild_player_scores_batch', {
    p_guild_code: 'blue',
    p_seasons: ['42']
  })
  fireEvent.click(screen.getByRole('button', { name: /Player’s guild Red/ }))
  expect(screen.getByText('of 18 in guild').parentElement).toHaveTextContent(
    '#3'
  )
  expect(screen.queryByText(/projected/)).not.toBeInTheDocument()
})

it('never substitutes a home rank while scores load or fail and lets the user retry', async () => {
  let rejectScores!: () => void
  const scores = new Promise((resolve) => {
    rejectScores = () => resolve({ error: new Error('No scores available') })
  })
  rpc.mockImplementation((name: string) =>
    name === 'get_guild_player_scores_batch'
      ? scores
      : Promise.resolve({ data: [blueAverage] })
  )
  openReport()
  await screen.findByText('Loading rank…')
  expect(screen.queryByText('#3')).not.toBeInTheDocument()
  expect(
    screen.getByRole('cell', { name: 'vs Blue -20% Home guild rank #3 of 12' })
  ).toBeVisible()
  rejectScores()
  const retry = await screen.findByRole('button', { name: 'Retry rank' })
  expect(screen.queryByText('#3')).not.toBeInTheDocument()
  rpc.mockResolvedValue({ data: [score('demo', 0)] })
  fireEvent.click(retry)
  const caption = await screen.findByText('projected vs 1 player')
  expect(caption.parentElement).toHaveTextContent('#2')
  expect(
    rpc.mock.calls.filter(([name]) => name === 'get_guild_boss_averages_batch')
  ).toHaveLength(1)
})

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
  const table = within(
    screen.getByRole('table', { name: 'Boss Performance results' })
  )
  await table.findByRole('columnheader', { name: 'vs Blue' })
  expect(table.getByText('Home guild rank #3 of 12')).toBeVisible()
  expect(table.getByText('-20%')).toBeVisible()
  expect(table.getByText('+7%')).toBeVisible()
  expect(screen.getByText('Avg Score').parentElement).toHaveTextContent('0.80')
  expect(await screen.findByText('Rank unavailable')).toBeVisible()
  expect(screen.queryByText('#3')).not.toBeInTheDocument()
  expect(rpc).toHaveBeenCalledWith('get_guild_boss_averages_batch', {
    p_guild_code: 'blue',
    p_seasons: ['42']
  })
  fireEvent.click(screen.getByRole('button', { name: /Player’s guild Red/ }))
  expect(table.getByText('+12%')).toBeVisible()
  expect(table.getByText('#3 of 12')).toBeVisible()
  expect(table.queryByText(/Home guild rank/)).not.toBeInTheDocument()
})

it('excludes a zero-damage attempt from the selected target average and overall weight', async () => {
  const second = 'Secondary_Mythic_1'
  rpc.mockImplementation(async (method: string) => ({
    data:
      method === 'get_guild_boss_averages_batch'
        ? [blueAverage, { ...blueAverage, boss_key: second, avg_damage: 400 }]
        : []
  }))
  openReport({
    ...player,
    bossStats: {
      [bossTarget]: { ...attack, tokens: 2, totalTokens: 2, crashes: 1 }
    },
    primeStats: {
      [second]: { ...attack, encounterId: 1, rarity: 'Mythic', set: 1 }
    }
  })
  await within(
    screen.getByRole('table', { name: 'Boss Performance results' })
  ).findByText('-20%')
  expect(screen.getByText('Avg Score').parentElement).toHaveTextContent('1.40')
})

it('ranks a qualified finisher by player ID and awards the same place for tied damage', async () => {
  const base = {
    Name: 'FixtureBossOne',
    rarity: 'Legendary',
    set: 2,
    encounterId: 0,
    damageType: 'Battle',
    maxHp: 5000
  }
  const rows = [
    {
      ...base,
      userId: 'synthetic-a',
      displayName: 'Sample',
      damageDealt: 1200,
      remainingHp: 3800
    },
    {
      ...base,
      userId: 'synthetic-b',
      displayName: 'Beta',
      damageDealt: 600,
      remainingHp: 4400
    },
    {
      ...base,
      userId: 'synthetic-c',
      displayName: 'Gamma',
      damageDealt: 950,
      remainingHp: 0
    },
    {
      ...base,
      userId: 'synthetic-d',
      displayName: 'Prior',
      damageDealt: 950,
      remainingHp: 0
    },
    {
      ...base,
      userId: 'synthetic-e',
      displayName: 'Other',
      damageDealt: 60,
      remainingHp: 0
    }
  ]
  const client = createSupabaseMock(() => createChainedMock(rows, null, ['gt']))
  client.rpc.mockResolvedValue({ data: [], error: null })
  const rankings = await fetchBossRankings({
    supabase: client as unknown as SupabaseClient,
    guildCode: 'red',
    season: '42',
    playerName: 'Sample',
    mappingPlayerId: 'synthetic-d',
    clusterCode: 'sample-group',
    currentStats: player
  })
  expect(rankings?.bossStats[bossTarget]).toMatchObject({
    guildRank: 2,
    totalPlayersOnBossGuild: 4
  })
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
  await within(
    screen.getByRole('table', { name: 'Boss Performance results' })
  ).findByText('-20%')
  expect(
    within(
      screen.getByRole('table', { name: 'Prime Performance results' })
    ).getByText('+40%')
  ).toBeVisible()
  expect(screen.getByRole('rowheader', { name: /Sky[ _]Guard/ })).toBeVisible()
  expect(screen.getByText('Avg Score').parentElement).toHaveTextContent('1.10')
})

it('shows unscored cluster targets as unavailable and does not overwrite a measured home zero', async () => {
  rpc.mockResolvedValue({ data: [blueAverage] })
  const reported = {
    ...player,
    vsClusterAvg: 0,
    vsGuildAvg: 0,
    hasGuildComparison: true,
    hasClusterComparison: false
  }
  const unscored = { ...attack, vsClusterAvg: 0, hasClusterComparison: false }
  openReport({
    ...reported,
    ...displayScores(reported),
    bossStats: { [bossTarget]: { ...unscored, ...displayScores(unscored) } }
  })
  await within(
    screen.getByRole('table', { name: 'Boss Performance results' })
  ).findByText('-20%')
  const table = within(
    screen.getByRole('table', { name: 'Boss Performance results' })
  )
  expect(table.getByText('—')).toBeVisible()
  expect(
    screen.getByRole('region', { name: 'Performance by target' })
  ).toHaveTextContent('No comparison')
  fireEvent.click(screen.getByRole('button', { name: /Player’s guild Red/ }))
  expect(screen.getAllByText('vs Red')[0]?.parentElement).toHaveTextContent(
    '+0%'
  )
  expect(screen.getByText('vs Cluster Avg').parentElement).toHaveTextContent(
    'No comparison'
  )
  expect(document.body).not.toHaveTextContent(/9999|9,999/)
})

it('keeps measured cluster parity and hides missing guild results even when a historical value exists', async () => {
  rpc.mockResolvedValue({ data: [] })
  const summary = {
    ...player,
    vsGuildAvg: 0,
    hasGuildComparison: false,
    vsClusterAvg: 0,
    hasClusterComparison: true
  }
  openReport({ ...summary, ...displayScores(summary) })
  fireEvent.click(screen.getByRole('button', { name: /Player’s guild Red/ }))
  expect(screen.getAllByText('vs Red')[0]?.parentElement).toHaveTextContent(
    'No comparison'
  )
  expect(screen.getByText('vs Cluster Avg').parentElement).toHaveTextContent(
    '+0%'
  )
  expect(document.body).not.toHaveTextContent(/9999|9,999/)
})

it('keeps a secondary guild score visible without displaying the primary guild’s rank', async () => {
  rpc.mockResolvedValue({ data: [blueAverage] })
  openReport({
    ...player,
    clusterRanking: 0,
    totalPlayersInCluster: 0,
    vsClusterAvg: 0,
    hasClusterComparison: true,
    historicalPerformance: {
      '42': {
        guild: 'blue',
        vsGuild: 15,
        vsCluster: 14,
        clusterRank: 27,
        totalPlayersInCluster: 130
      }
    }
  })
  await within(
    screen.getByRole('table', { name: 'Boss Performance results' })
  ).findByText('-20%')
  const tile = screen.getByText('vs Cluster Avg').parentElement?.parentElement
  expect(tile).toHaveTextContent('+0%')
  expect(tile).not.toHaveTextContent('#27')
  fireEvent.click(screen.getByRole('button', { name: /Player’s guild Red/ }))
  expect(tile).toHaveTextContent('+0%')
  expect(tile).not.toHaveTextContent('#27')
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
  await within(
    screen.getByRole('table', { name: 'Boss Performance results' })
  ).findByText('+0%')
  expect(
    screen.getAllByText('vs Blue')[0]?.parentElement?.parentElement
  ).toHaveTextContent('+0%')
})

it('shows an unavailable standing when the guild has no scored hits on this target', async () => {
  rpc.mockResolvedValue({ data: [] })
  openReport()
  await within(
    screen.getByRole('table', { name: 'Boss Performance results' })
  ).findByRole('columnheader', { name: 'vs Blue' })
  const targets = screen.getByRole('region', { name: 'Performance by target' })
  expect(targets).toHaveTextContent('No comparison')
  expect(
    screen.getAllByText('vs Blue')[0]?.parentElement?.parentElement
  ).toHaveTextContent('—')
  expect(screen.getByText('Avg Score').parentElement).toHaveTextContent('--')
  expect(screen.queryByText('#3')).not.toBeInTheDocument()
  expect(screen.queryByText(/projected/)).not.toBeInTheDocument()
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
  await screen.findByRole('button', { name: 'Retry comparison' })
  expect(screen.getByRole('columnheader', { name: 'vs Red' })).toBeVisible()
  expect(
    within(
      screen.getByRole('table', { name: 'Boss Performance results' })
    ).getByText('+12%')
  ).toBeVisible()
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
  fireEvent.click(screen.getByRole('button', { name: 'Retry comparison' }))
  await screen.findByRole('columnheader', { name: 'vs Blue' })
  expect(
    within(
      screen.getByRole('table', { name: 'Boss Performance results' })
    ).getByText('-20%')
  ).toBeVisible()
})

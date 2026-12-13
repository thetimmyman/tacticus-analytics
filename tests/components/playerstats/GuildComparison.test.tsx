import { act, renderHook, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { expect, it, vi } from 'vitest'
import type { PlayerStats } from '@/app/components/playerstats/types'
import {
  useGuildComparisonOverlay,
  VS_GUILD_NA
} from '@/app/components/playerstats/hooks/useGuildComparisonOverlay'
const { rpc } = vi.hoisted(() => ({ rpc: vi.fn() }))
vi.mock('@/app/lib/db/client', () => ({ dbClient: () => ({ rpc }) }))

const encounter = 'Magnus_Mythic_1'
const boss = {
  avgDamage: 200,
  tokens: 3,
  damage: 600,
  crashes: 0,
  sweeps: 0,
  totalDamageWithSweeps: 600,
  vsGuildAvg: 21,
  guildRank: 2,
  totalPlayersOnBossGuild: 20,
  encounterId: 0
}
const playerStats = {
  vsGuildAvg: 21,
  guildRanking: 2,
  totalPlayersInGuild: 20,
  bossStats: { [encounter]: boss },
  primeStats: {}
} as unknown as PlayerStats
const average = {
  boss_key: encounter,
  season: '112',
  avg_damage: 200,
  battle_count: 11,
  total_damage: 2200
}
function renderComparison(stats = playerStats) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } }
  })
  const hook = renderHook(
    () =>
      useGuildComparisonOverlay({
        playerStats: stats,
        playerGuildCode: 'EXAMPLE',
        playerGuildName: 'Example Alliance',
        userGuildCode: 'OTHER',
        userGuildName: 'Example League',
        season: '112'
      }),
    {
      wrapper: ({ children }: { children: ReactNode }) => (
        <QueryClientProvider client={client}>{children}</QueryClientProvider>
      )
    }
  )
  act(() => hook.result.current.setCompareToUserGuild(true))
  return hook.result
}
it('never relabels the original guild’s rank or score while averages are pending or unavailable', async () => {
  rpc
    .mockResolvedValueOnce({ error: new Error('Unavailable') })
    .mockResolvedValueOnce({ data: [average] })
  const result = renderComparison()
  expect(result.current.comparisonGuildLabel).toBe('Example Alliance')
  expect(result.current.effectiveStats).toBe(playerStats)
  await waitFor(() => expect(result.current.comparisonFailed).toBe(true))
  expect(result.current.comparisonGuildLabel).toBe('Example Alliance')
  expect(result.current.effectiveStats).toBe(playerStats)
  act(() => result.current.retryComparison())
  await waitFor(() => expect(result.current.effectiveStats.vsGuildAvg).toBe(0))
  expect(result.current.comparisonGuildLabel).toBe('Example League')
  expect(result.current.showingUserGuild).toBe(true)
  expect(result.current.effectiveStats.guildRanking).toBe(2)
  act(() => result.current.setCompareToUserGuild(false))
  expect(result.current.effectiveStats).toBe(playerStats)
})
it('keeps a missing target distinct from a measured tie', async () => {
  rpc.mockResolvedValueOnce({
    data: [
      { ...average, season: '111' },
      { ...average, boss_key: encounter.replace(/_1$/, '_2') }
    ]
  })
  const result = renderComparison()
  await waitFor(() => expect(result.current.showingUserGuild).toBe(true))
  expect(result.current.effectiveStats.vsGuildAvg).toBe(VS_GUILD_NA)
})
it('does not reuse the same undifferentiated benchmark for two distinct encounters', async () => {
  rpc.mockResolvedValueOnce({ data: [average] })
  const result = renderComparison({
    ...playerStats,
    primeStats: {
      [encounter]: { ...playerStats.bossStats[encounter]!, encounterId: 1 }
    }
  })
  await waitFor(() => expect(result.current.showingUserGuild).toBe(true))
  expect(result.current.effectiveStats.vsGuildAvg).toBe(VS_GUILD_NA)
  expect(result.current.effectiveStats.bossStats[encounter]?.vsGuildAvg).toBe(
    VS_GUILD_NA
  )
  expect(result.current.effectiveStats.primeStats[encounter]?.vsGuildAvg).toBe(
    VS_GUILD_NA
  )
})

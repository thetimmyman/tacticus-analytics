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
  boss_name: 'Magnus',
  rarity: 'Mythic',
  set_num: 1,
  avg_damage: 200,
  hit_count: 11,
  encounter_id: 0
}
function renderComparison() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } }
  })
  const hook = renderHook(
    () =>
      useGuildComparisonOverlay({
        playerStats,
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
  expect(result.current.effectiveStats.vsGuildAvg).toBe(VS_GUILD_NA)
  expect(
    result.current.effectiveStats.bossStats[encounter]?.guildRank
  ).toBeUndefined()
  await waitFor(() => expect(result.current.comparisonFailed).toBe(true))
  expect(result.current.effectiveStats.bossStats[encounter]?.vsGuildAvg).toBe(
    VS_GUILD_NA
  )
  act(() => result.current.retryComparison())
  await waitFor(() => expect(result.current.effectiveStats.vsGuildAvg).toBe(0))
  expect(result.current.effectiveStats.guildRanking).toBeUndefined()
  act(() => result.current.setCompareToUserGuild(false))
  expect(result.current.effectiveStats).toBe(playerStats)
})
it('keeps a missing encounter distinct from a true match', async () => {
  rpc.mockResolvedValueOnce({
    data: [{ ...average, encounter_id: 1, hit_count: 49 }]
  })
  const result = renderComparison()
  await waitFor(() =>
    expect(result.current.isLoadingUserGuildAverages).toBe(false)
  )
  expect(result.current.effectiveStats.vsGuildAvg).toBe(VS_GUILD_NA)
})
it('compares bosses only with the matching encounter even if another encounter has more hits', async () => {
  rpc.mockResolvedValueOnce({
    data: [
      average,
      { ...average, encounter_id: 1, hit_count: 49, avg_damage: 100 }
    ]
  })
  const result = renderComparison()
  await waitFor(() =>
    expect(result.current.isLoadingUserGuildAverages).toBe(false)
  )
  expect(result.current.effectiveStats.vsGuildAvg).toBe(0)
  expect(result.current.effectiveStats.bossStats[encounter]?.vsGuildAvg).toBe(0)
})

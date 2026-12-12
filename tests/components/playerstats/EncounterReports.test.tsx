import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { it, expect, vi, beforeEach } from 'vitest'
import { BossDetailSection } from '@/app/components/playerstats/BossDetailSection'
import type { BossStatDetail } from '@/app/components/playerstats/types'
import { VS_GUILD_NA } from '@/app/components/playerstats/hooks/useGuildComparisonOverlay'
const { player, guild } = vi.hoisted(() => ({
  player: vi.fn(),
  guild: vi.fn()
}))
vi.mock('@/app/lib/hooks/queries', () => ({
  usePlayerDamageByBossLoop: player,
  useDamageByBossLoop: guild
}))

const boss: BossStatDetail = {
  damage: 900000,
  tokens: 2,
  avgDamage: 450000,
  biggestHit: 480000,
  vsClusterAvg: 1.6,
  vsGuildAvg: 13.5,
  crashes: 1,
  sweeps: 0,
  oneShots: 0,
  totalTokens: 3,
  totalDamageWithSweeps: 900000,
  avgDamageWithSweeps: 300000,
  set: 1,
  rarity: 'Mythic',
  encounterId: 0,
  guildRank: 4,
  totalPlayersOnBossGuild: 23
}
const lap = {
  loop: 1,
  bossName: 'M2 Magnus',
  avgDamage: 420000,
  maxDamage: 420000,
  totalDamage: 420000,
  hitCount: 1,
  sweepCount: 0,
  oneShotCount: 0,
  crashCount: 0,
  isPrime: false,
  startTime: null,
  endTime: null,
  effAvgDamage: 420000
}
const report = (overrides: Partial<BossStatDetail> = {}) =>
  render(
    <BossDetailSection
      bossStats={{ Magnus_Mythic_1: { ...boss, ...overrides } }}
      primeStats={{}}
      hasValidCluster={true}
      season="112"
      guildCode="EXAMPLE"
      playerName="Example Cedar"
    />
  )
beforeEach(() => {
  guild.mockReturnValue({
    data: { detailedData: [lap, { ...lap, loop: 2 }, { ...lap, loop: 3 }] }
  })
  player.mockReturnValue({
    data: {
      detailedData: [
        { ...lap, loop: 2 },
        { ...lap, loop: 2, isPrime: true, totalDamage: 220000 }
      ]
    }
  })
})
it('keeps a missed opening lap and prime separate, and links to the same season', async () => {
  const user = userEvent.setup()
  report()
  const links = screen.getAllByRole('link', { name: /Magnus/ })
  expect(links[0]).toHaveAttribute('href', '/boss?boss=Magnus&season=112')
  const controls = screen.getAllByRole('button', {
    name: /Lap details for M2 Magnus/
  })
  expect(controls.length).toBeGreaterThan(0)
  const control = controls[0]!
  control.focus()
  await user.keyboard('{Enter}')
  expect(control).toHaveAttribute('aria-expanded', 'true')
  const details = document.getElementById(
    control.getAttribute('aria-controls')!
  )!
  expect(within(details).getByText('Lap 2')).toBeVisible()
  expect(details).not.toHaveTextContent('Lap 3')
  expect(details).not.toHaveTextContent('220,000')
  await user.keyboard(' ')
  expect(control).toHaveAttribute('aria-expanded', 'false')
})
it('keeps the original target totals when lap data fails and lets the user retry', async () => {
  const retry = vi.fn()
  player.mockReturnValue({ isError: true, refetch: retry })
  report()
  expect(screen.getByText('Boss Performance')).toBeVisible()
  await userEvent.click(
    screen.getByRole('button', { name: 'Retry player laps' })
  )
  expect(retry).toHaveBeenCalledOnce()
})
it('keeps percentages beyond the old radar limits, and does not plot a missing baseline', () => {
  report({ vsGuildAvg: VS_GUILD_NA, vsClusterAvg: 82.6 })
  const comparison = screen.getByRole('region', {
    name: 'Performance by target'
  })
  expect(comparison).toHaveTextContent('+82.6%')
  expect(comparison).toHaveTextContent('No comparison')
  expect(comparison).not.toHaveTextContent('0.0%')
})

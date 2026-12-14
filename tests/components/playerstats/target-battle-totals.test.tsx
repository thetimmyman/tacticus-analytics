import { render, screen, within } from '@testing-library/react'
import { expect, it } from 'vitest'
import { BossPerformanceTable } from '@/app/components/playerstats/boss-detail/BossPerformanceTable'
import type { BossStatDetail } from '@/app/components/playerstats/types'

const finishes: BossStatDetail = {
  damage: 0,
  tokens: 0,
  sweeps: 2,
  oneShots: 0,
  crashes: 0,
  biggestHit: 700,
  totalDamageWithSweeps: 840,
  totalTokens: 2,
  avgDamageWithSweeps: 420,
  // Only the larger of the two finishes qualifies against the reference.
  avgDamage: 700,
  vsGuildAvg: 40,
  vsClusterAvg: 25,
  rarity: 'Legendary',
  set: 1
}

it('counts every battle on the target row and mobile card while keeping qualifying scores separate', () => {
  render(
    <BossPerformanceTable
      title="Boss Performance"
      entries={[
        [
          'FixtureOther_Legendary_1',
          {
            ...finishes,
            damage: 600,
            tokens: 2,
            sweeps: 0,
            crashes: 1,
            totalDamageWithSweeps: 600,
            avgDamageWithSweeps: 300,
            avgDamage: 600,
            biggestHit: 600,
            vsGuildAvg: 20
          }
        ],
        ['FixtureFinishes_Legendary_1', finishes]
      ]}
      expandedBosses={new Set()}
      toggleBossExpanded={() => {}}
      getLoopDetailsForBoss={() => []}
      hasValidCluster
      guildLabel="vs Blue"
      guildRankTitle="Guild Rank"
    />
  )

  const [, first, second] = screen.getAllByRole('row')
  expect(first).toHaveTextContent('FixtureFinishes')
  expect(
    within(first!)
      .getAllByRole('cell')
      .slice(3, 7)
      .map((cell) => cell.textContent)
  ).toEqual(['840', '420', '2', '2'])
  expect(first).toHaveTextContent('1.40')
  expect(first).toHaveTextContent('+40%')
  expect(first).toHaveTextContent('+25%')
  expect(
    within(second!)
      .getAllByRole('cell')
      .slice(3, 6)
      .map((cell) => cell.textContent)
  ).toEqual(['600', '300', '2'])

  // Both compact cards and wide table rows use the same battle totals.
  expect(screen.getAllByText('840')).toHaveLength(2)
  expect(screen.getAllByText('420')).toHaveLength(2)
  expect(screen.getAllByText('1.40')).toHaveLength(2)
  expect(screen.getAllByText('Avg/token')).toHaveLength(3)
})

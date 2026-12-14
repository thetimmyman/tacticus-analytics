import { render, screen, within } from '@testing-library/react'
import { expect, it } from 'vitest'
import { BossPerformanceTable } from '@/app/components/playerstats/boss-detail/BossPerformanceTable'
import { playerLaps } from '@/app/components/playerstats/boss-detail/report-laps'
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
      laps={playerLaps([], [])}
      failed={false}
      pending={false}
      hasValidCluster
      guildLabel="vs Blue"
    />
  )

  // One responsive row supplies both the compact card and the wide table.
  const [, first, second] = screen.getAllByRole('row')
  expect(first).toHaveTextContent('Fixture Finishes')
  const totals = (row: HTMLElement) =>
    within(row)
      .getAllByRole('cell')
      .slice(1, 4)
      .map((cell) => cell.textContent)
  expect(totals(first!)).toEqual(['Damage840', 'Avg/token420', 'Tokens2'])
  expect(first).toHaveTextContent('2 sweeps')
  expect(first).toHaveTextContent('1.40')
  expect(first).toHaveTextContent('+40%')
  expect(first).toHaveTextContent('+25%')
  expect(totals(second!)).toEqual(['Damage600', 'Avg/token300', 'Tokens2'])
  expect(screen.getByRole('columnheader', { name: 'Avg/token' })).toBeTruthy()
})

it('distinguishes a failed token from an unavailable per-token average', () => {
  render(
    <BossPerformanceTable
      title="Prime Performance"
      entries={[
        [
          'FixtureNoResult_Legendary_1',
          {
            ...finishes,
            sweeps: 0,
            crashes: 0,
            totalDamageWithSweeps: 0,
            totalTokens: 0,
            avgDamageWithSweeps: 0
          }
        ],
        [
          'FixtureCrash_Legendary_1',
          {
            ...finishes,
            sweeps: 0,
            crashes: 1,
            totalDamageWithSweeps: 0,
            tokens: 1,
            totalTokens: 1,
            avgDamageWithSweeps: 0
          }
        ]
      ]}
      laps={playerLaps([], [])}
      failed={false}
      pending={false}
      primes
      hasValidCluster={false}
      guildLabel="vs Blue"
    />
  )
  const [, noResult, crash] = screen.getAllByRole('row')
  expect(noResult).toHaveTextContent('Avg/token—')
  expect(crash).toHaveTextContent('Avg/token0')
})

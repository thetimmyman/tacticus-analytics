import { describe, expect, it, vi } from 'vitest'
import { render, screen, fireEvent, within } from '@testing-library/react'
import { trends, clusterBosses } from '../../.storybook/fixtures/guild-trends'
import { TrendChartCard } from '@/app/components/guild-trends/TrendChartCard'
import {
  seasonWindow,
  measureChange,
  measureValue,
  trendGeometry
} from '@/app/components/guild-trends/guild-measures'
import { GuildSeasonTable } from '@/app/components/guild-trends/GuildSeasonTable'
vi.mock('@/app/components/ui/PlayerLink', () => ({
  PlayerLink: ({ playerName }: { playerName: string }) => (
    <span>{playerName}</span>
  )
}))
import { buildResult } from '@/app/lib/calculations/experimental/player-season-rankings'
import { BossComparison } from '@/app/components/guild-trends/BossComparison'
import {
  seasonScores,
  completedSeasons,
  playerLabel
} from '@/app/components/guild-trends/season-scores'
vi.mock('@/app/components/ui/BossLink', () => ({
  BossLink: ({ bossName, season }: { bossName: string; season: string }) => (
    <span>
      {bossName} {season}
    </span>
  )
}))

const first = trends[0]!,
  last = trends.at(-1)!
describe('Guild season comparison', () => {
  it('keeps missing seasons in place without drawing through them', () => {
    const rows = seasonWindow([last, { ...first, season: '110' }], '112')
    expect(rows.map((r) => r.season)).toEqual(['110', '111', '112'])
    expect(rows[1]?.data).toBeNull()
    const chart = trendGeometry(rows, 'total_damage')
    expect(chart.points[1]?.y).toBeNull()
    expect(chart.lines).toHaveLength(2)
    expect(chart.trend?.cagr).toBeCloseTo(
      (Math.sqrt(last.total_damage / first.total_damage) - 1) * 100
    )
  })
  it('keeps real zeroes and missing baselines separate', () => {
    expect(measureValue('vs_cluster_percent', 0)).toBe('0.0%')
    expect(measureValue('avg_damage_per_token', null)).toBe('—')
    expect(measureChange('total_damage', 100, 0)).toBe('—')
    expect(measureChange('total_damage', 0, 100)).toBe('-100.0%')
    expect(measureChange('participation_rate', 92.3, 89.7)).toBe('+2.6 pp')
    expect(measureChange('vs_cluster_percent', -3, 2)).toBe('-5.0 pp')
    expect(measureChange('reliability_score', 72, 63)).toBe('+9.0')
    expect(measureChange('total_battles', null, 4)).toBe('—')
  })
  it('reports both selected seasons exactly, including on a one-season report', () => {
    const { rerender } = render(
      <TrendChartCard data={trends} latestSeason="112" hasCluster />
    )
    const chart = screen.getByRole('slider', { name: 'Inspect season' })
    expect(chart).toHaveAttribute(
      'aria-valuetext',
      expect.stringContaining('182,481,403')
    )
    fireEvent.change(chart, { target: { value: '6' } })
    expect(chart).toHaveAttribute(
      'aria-valuetext',
      expect.stringContaining('Season 109')
    )
    fireEvent.change(screen.getByLabelText('Compare with season'), {
      target: { value: '103' }
    })
    fireEvent.click(screen.getByRole('button', { name: 'Swap seasons' }))
    expect(chart).toHaveAttribute(
      'aria-valuetext',
      expect.stringContaining('Season 103')
    )
    fireEvent.click(screen.getByRole('button', { name: /^Tokens used/ }))
    expect(chart).toHaveAttribute(
      'aria-valuetext',
      expect.stringContaining('636')
    )
    rerender(
      <TrendChartCard data={[last]} latestSeason="112" hasCluster={false} />
    )
    expect(screen.queryByRole('slider')).not.toBeInTheDocument()
    expect(
      screen.queryByRole('button', { name: /Swap seasons/ })
    ).not.toBeInTheDocument()
    expect(
      screen.queryByRole('button', { name: /vs cluster/i })
    ).not.toBeInTheDocument()
    expect(
      screen.getByRole('heading', { name: 'Tokens used · S112' })
        .nextElementSibling
    ).toHaveTextContent('673')
  })
  it('supports exact season inspection with all measures and no cluster data', () => {
    render(<GuildSeasonTable data={[last]} hasCluster={false} />)
    const summary = within(
      screen.getByRole('region', { name: 'Season history' })
    )
    expect(summary.queryByText('Cluster rank')).not.toBeInTheDocument()
    expect(summary.getAllByText('93.3%').length).toBeGreaterThan(0)
    expect(summary.getAllByText('182,481,403').length).toBeGreaterThan(0)
  })
})

describe('Boss averages', () => {
  it('keeps level and season in scope, distinguishes a tie from a missing average and ignores side encounters', () => {
    render(
      <BossComparison
        data={[
          ...clusterBosses,
          {
            ...clusterBosses[0]!,
            boss_name: 'Only a side',
            encounter_type: 'Prime'
          },
          {
            ...clusterBosses[0]!,
            boss_name: 'No comparison',
            set: 3,
            cluster_avg_damage: 0,
            vs_cluster_percent: 0
          }
        ]}
        season="112"
      />
    )
    expect(screen.queryByText(/Only a side/)).toBeNull()
    expect(screen.getByText('M2')).toBeVisible()
    expect(screen.getByText('L4')).toBeVisible()
    expect(screen.getAllByText(/Mortarion 112/)).toHaveLength(2)
    expect(screen.getByText('+48.9%')).toBeVisible()
    expect(screen.getByText('-22.8%')).toBeVisible()
    expect(screen.getAllByText('0.0%')).toHaveLength(1)
    expect(screen.getAllByText('No baseline')).toHaveLength(2)
  })
})
describe('Season scores', () => {
  const { rows } = buildResult(
    [
      { season: '111', userId: 'sample-1', vsGuild: 10 },
      { season: '111', userId: 'sample-2', vsGuild: 10 },
      { season: '110', userId: 'sample-3', vsGuild: -5 },
      { season: '111', userId: 'sample-4', vsGuild: 0 }
    ],
    new Map([
      ['sample-1', { displayName: 'Arden', isCurrent: true }],
      ['sample-2', { displayName: 'Cedar', isCurrent: true }],
      ['sample-4', { displayName: 'Birch', isCurrent: false }]
    ]),
    ['111', '110']
  )
  it('caps targets at five completed seasons and leaves out the season in progress', () => {
    expect(completedSeasons('112', 10, 'target-weighted')).toEqual([
      '111',
      '110',
      '109',
      '108',
      '107'
    ])
    expect(completedSeasons('112', 10, 'token-weighted')).toHaveLength(10)
    expect(completedSeasons('3', 5, 'battle-weighted')).toEqual(['2', '1'])
  })
  it('preserves ties and true zeroes, with missing results last in either direction', () => {
    const order = (direction: 'asc' | 'desc') =>
      seasonScores(rows, '111', direction)
    expect(order('desc').map((item) => item.rank)).toEqual([1, 1, 3, null])
    expect(order('asc').map((item) => item.rank)).toEqual([3, 1, 1, null])
    expect(order('asc')[0]?.value).toBe(0)
    expect(playerLabel(order('asc')[3]!.player)).toBe('Unknown player')
  })
})

import { describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, within } from '@testing-library/react'

vi.mock('@/app/(dashboard)/wars/_components/PlayerRankingPanel', () => ({
  PlayerRankingPanel: () => null
}))

vi.mock('@/app/hooks/useMemberLabels', () => ({
  useMemberLabels: () => ({
    labelFor: (name: string | null | undefined) => name ?? '',
    labelMap: new Map(),
    isLoading: false
  })
}))

vi.mock('next/navigation', () => ({
  useSearchParams: () => new URLSearchParams('season=112')
}))

const mockWarAnalyticsData = {
  wars: [
    {
      war_id: 'war-1',
      opponent_guild_name: 'Blood Ravens',
      war_result: 'win',
      guild_score: 5000,
      opponent_score: 3200,
      war_start_date: '2026-07-01T00:00:00Z',
      war_end_date: '2026-07-03T00:00:00Z',
      war_season: 1,
      battlefield_level: 5
    }
  ],
  players: [
    {
      playerId: 'p1',
      player: 'Sample Ranger',
      wars: 3,
      attempts: 10,
      wins: 8,
      score: 12000,
      scored: 10,
      avgScore: 1200,
      winRate: 80
    }
  ],
  seasons: [1],
  offenseAttempts: 10,
  offenseWins: 8,
  defenseAttempts: 0,
  defenseHolds: 0,
  playerActivity: [
    {
      playerId: 'p1',
      player: 'Sample Ranger',
      warsParticipated: 3,
      totalWars: 3,
      participationRate: 100,
      lastActiveWarDate: '2026-07-03T00:00:00Z',
      warsInactive: 0,
      attempts: 10,
      wins: 8,
      score: 12000,
      scored: 10,
      avgScore: 1200,
      winRate: 80
    }
  ],
  warPoints: { players: [], chartMax: 0, totalAttempts: 0 },
  attempts: [],
  allMembers: []
}

vi.mock(
  '@/app/(dashboard)/wars/_components/_hooks/useWarAnalyticsData',
  () => ({
    useWarAnalyticsData: () => ({
      data: mockWarAnalyticsData,
      refetch: vi.fn(),
      isLoading: false,
      error: null
    }),
    EMPTY_WAR_POINTS_SUMMARY: { players: [], chartMax: 0, totalAttempts: 0 },
    buildWarPointsScore: () => ({ players: [], chartMax: 0, totalAttempts: 0 })
  })
)

import WarAnalytics from '@/app/(dashboard)/wars/_components/WarAnalytics'

describe('WarAnalytics', () => {
  function open(name: string) {
    fireEvent.click(screen.getByRole('tab', { name }))
    expect(screen.getByRole('tab', { name })).toHaveAttribute(
      'aria-selected',
      'true'
    )
  }
  it('keeps match reports, all players and activity visible in their named views', () => {
    render(<WarAnalytics guildCode="TEST" />)
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(
      'Guild Metrics'
    )
    expect(screen.getByRole('combobox', { name: 'War range' })).toHaveValue('6')
    const row = () => within(screen.getByRole('table')).getAllByRole('row')[1]!
    expect(
      within(row()).getByRole('link', { name: 'Blood Ravens' })
    ).toHaveAttribute('href', '/wars/war-1?season=112')
    for (const label of ['Win', '5,000', '3,200', '+1,800', '2026-07-03'])
      expect(row()).toHaveTextContent(label)
    open('Players')
    for (const label of ['Sample Ranger', '3', '10', '80%', '12,000', '1,200'])
      expect(row()).toHaveTextContent(label)
    open('Activity')
    for (const label of [
      'Sample Ranger',
      '3/3',
      '100%',
      '10',
      '80%',
      '12,000',
      '1,200',
      '2026-07-03'
    ])
      expect(row()).toHaveTextContent(label)
    expect(
      screen.getByRole('button', { name: 'Copy roster summary' })
    ).toBeEnabled()
  })
  it('scopes individual exclusions to War Points and resets them on a range change', () => {
    render(<WarAnalytics guildCode="TEST" />)
    open('War Points')
    fireEvent.click(screen.getByText(/Choose wars/))
    const selected = () => screen.getByRole('button', { name: /Blood Ravens/ })
    expect(selected()).toHaveAttribute('aria-pressed', 'true')
    fireEvent.click(selected())
    expect(selected()).toHaveAttribute('aria-pressed', 'false')
    expect(screen.getByRole('button', { name: 'Share recap' })).toBeDisabled()
    expect(screen.getByText(/Select at least one war/)).toBeVisible()
    open('Overview')
    expect(screen.getByRole('table')).toHaveTextContent('Blood Ravens')
    open('War Points')
    fireEvent.change(screen.getByRole('combobox', { name: 'War range' }), {
      target: { value: 'season:1' }
    })
    expect(screen.getByRole('combobox', { name: 'War range' })).toHaveValue(
      'season:1'
    )
    expect(screen.getByText(/1 of 1 included/)).toBeVisible()
  })
})

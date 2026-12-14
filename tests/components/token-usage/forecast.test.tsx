import { expect, it, vi } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import type { SeasonForecastEnvelope } from '@/app/lib/season-forecast/forecast-service'
import { mergeLapProjection } from '@/app/lib/season-forecast/lap-projection-display'
import type { SeasonOutlookProjection } from '@/app/lib/season-forecast/season-outlook-reduce'
import SeasonFeasibilityCard from '@/app/components/token-usage/SeasonFeasibilityCard'
import CapWasteBanner from '@/app/components/token-usage/CapWasteBanner'
vi.mock('@/app/components/ui/BossPortrait', () => ({
  BossPortrait: ({ bossName }: { bossName: string }) => <span>{bossName}</span>
}))
const raw: SeasonForecastEnvelope = {
  season: { number: 110, seconds_remaining: 83100, starts_at: '', ends_at: '' },
  tokens: {
    available_now: 22,
    yet_to_regen: 17,
    capacity: 39,
    cap_bound_players: 2,
    estimated_cap_waste: 3
  },
  bombs: { available_now: 12, yet_to_regen: 7, capacity: 19 },
  lap_projection: {
    current_lap: 1,
    tokens_into_current_lap: 17,
    projected_lap_cost: 20,
    basis: 'last_n_laps',
    n: 2,
    projected_finish_lap: 3,
    projected_finish_pct: 0.37,
    confidence: 'medium'
  },
  per_player: []
}
const outlook: SeasonOutlookProjection = {
  guildCode: 'EXAMPLE',
  season: 110,
  generatedAt: '',
  secondsRemaining: 83100,
  memberCount: 20,
  seasonMaxTokensPerPlayer: 28,
  seasonBudget: 560,
  tokensUsed: 480,
  tokensRemaining: 43,
  projectedWaste: 7,
  playersAtCapRisk: 3,
  projectedForwardSpend: 36,
  finish: {
    stageCode: 'M1',
    bossName: 'Magnus',
    loopIndex: 2,
    pctIntoFinalStage: 0.73,
    bossesDefeatedForward: 3
  },
  confidence: 'high'
}
it('distinguishes a stage forecast from lap progress and hides superseded finish details', () => {
  const { rerender } = render(<SeasonFeasibilityCard forecast={raw} />)
  expect(screen.getByText('Lap 4')).toBeVisible()
  expect(screen.getByText(/37% of lap/)).toBeVisible()
  expect(screen.getByText('39')).toBeVisible()
  expect(screen.getByRole('link', { name: /Season planner/i })).toHaveAttribute(
    'href',
    '/boss-assignments/season?season=110'
  )
  const lap = mergeLapProjection(raw.lap_projection!, outlook)!
  rerender(
    <SeasonFeasibilityCard
      forecast={{ ...raw, lap_projection: lap }}
      outlook={outlook}
    />
  )
  expect(screen.getByText('Lap 3')).toBeVisible()
  expect(screen.getByText('73% of stage boss HP dealt')).toBeVisible()
  expect(screen.queryByText(/^(On track|Watch|At risk)$/)).toBeNull()
  rerender(<SeasonFeasibilityCard forecast={{ ...raw, lap_projection: lap }} />)
  expect(screen.getByText('73% of stage boss HP dealt')).toBeVisible()
  expect(screen.queryByText(/of lap/)).toBeNull()
  rerender(
    <SeasonFeasibilityCard
      forecast={{ ...raw, lap_projection: lap }}
      outlook={outlook}
    />
  )
  expect(screen.getByText('43')).toBeVisible()
  rerender(
    <SeasonFeasibilityCard
      forecast={{ ...raw, lap_projection: { ...lap, current_lap: 4 } }}
      outlook={outlook}
    />
  )
  expect(screen.getByText(/projection is updating/)).toBeVisible()
  expect(screen.queryByText(/73%/)).not.toBeInTheDocument()
})
it('retains a session dismissal for one guild and season and omits elapsed warnings', () => {
  const { rerender } = render(
    <CapWasteBanner
      forecast={raw}
      outlook={outlook}
      guildCode="EXAMPLE"
      season="110"
    />
  )
  expect(screen.getByText(/3 players/)).toBeVisible()
  fireEvent.click(screen.getByRole('button', { name: /Dismiss/ }))
  expect(screen.queryByText(/3 players/)).not.toBeInTheDocument()
  rerender(<CapWasteBanner forecast={raw} guildCode="ALPHA" season="110" />)
  expect(screen.getByText(/2 players/)).toBeVisible()
  rerender(
    <CapWasteBanner
      forecast={{ ...raw, season: { ...raw.season, seconds_remaining: 0 } }}
      guildCode="ALPHA"
      season="110"
    />
  )
  expect(screen.queryByText(/2 players/)).not.toBeInTheDocument()
})

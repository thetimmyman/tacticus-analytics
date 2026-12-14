import { expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import type { SeasonForecastEnvelope } from '@/app/lib/season-forecast/forecast-service'
import type { SeasonOutlookProjection } from '@/app/lib/season-forecast/season-outlook-reduce'
import SeasonOutlookCard from '@/app/components/briefing/SeasonOutlookCard'
vi.mock('@/app/components/ui/BossPortrait', () => ({
  BossPortrait: () => null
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

const card = (
  forecast: SeasonForecastEnvelope | null,
  sim: SeasonOutlookProjection | null,
  isOfficer = true
) => (
  <SeasonOutlookCard
    forecast={forecast}
    outlook={sim}
    isOfficer={isOfficer}
    guildCode="EXAMPLE"
  />
)
it('separates lap, stage damage, token spend and the officer link', () => {
  const { rerender } = render(card(raw, outlook))
  const section = screen.getByRole('region', { name: 'Season outlook' })
  expect(section).toHaveTextContent('73% of stage boss HP dealt')
  expect(section).toHaveTextContent('Stage M1')
  expect(section).toHaveTextContent('Magnus')
  expect(section).toHaveTextContent('17 tokens used · 20 estimated')
  expect(section).not.toHaveTextContent(/into lap|lap cleared|37%|Lap 4/)
  expect(
    screen.getByRole('img', { name: 'Lap 2 now, projected finish on Lap 3' })
  ).toBeVisible()
  expect(
    screen.getByRole('link', { name: 'Open forecast detail' })
  ).toHaveAttribute('href', '/token-usage?guild=EXAMPLE&season=110')
  rerender(
    card(
      raw,
      {
        ...outlook,
        finish: { ...outlook.finish!, loopIndex: 1, pctIntoFinalStage: 0.999 }
      },
      false
    )
  )
  expect(section).toHaveTextContent('>99% of stage boss HP dealt')
  expect(
    screen.getByRole('img', { name: 'Lap 2 now, projected finish on this lap' })
  ).toBeVisible()
  expect(screen.queryByRole('link')).toBeNull()
})
it('hides an overtaken forecast and suppresses an unanchored finish', () => {
  const { rerender } = render(
    card(
      { ...raw, lap_projection: { ...raw.lap_projection!, current_lap: 6 } },
      outlook
    )
  )
  const section = screen.getByTestId('season-outlook-card')
  expect(section).toHaveTextContent('Lap 7')
  expect(section).toHaveTextContent(/projection is updating/)
  expect(section).not.toHaveTextContent(/73%|Magnus|confidence|37%|Lap 3/)
  rerender(card(null, outlook))
  expect(section).not.toHaveTextContent(/73%|Magnus|confidence|Lap 3/)
  expect(section).toHaveTextContent('43')
  expect(section).toHaveTextContent(/elapsed/)
})
it('shows elapsed time alone without a simulation, and no stale warnings after season end', () => {
  const { rerender } = render(card(raw, null))
  const section = screen.getByTestId('season-outlook-card')
  expect(section).toHaveTextContent(/elapsed/)
  expect(section).not.toHaveTextContent(/37%|Lap 4|confidence/)
  rerender(
    card({ ...raw, season: { ...raw.season, seconds_remaining: 0 } }, outlook)
  )
  expect(section).toHaveTextContent('Season closed')
  expect(section).not.toHaveTextContent(
    /73%|Magnus|confidence|cap tokens|spendable|Waste risk|elapsed/
  )
  rerender(card(null, null))
  expect(section).toHaveTextContent('Forecast unavailable')
  expect(section).not.toHaveTextContent('0%')
})
it('retains cost and cap guidance without forcing a result from a partial model', () => {
  render(
    card(raw, {
      ...outlook,
      playersAtCapRisk: 1,
      budget: {
        stagesWithTargets: 3,
        projectedSpendTokens: 36,
        targetBudgetTokens: 31,
        projectedSpendVsBudgetTokens: 5
      }
    })
  )
  const section = screen.getByTestId('season-outlook-card')
  expect(section).toHaveTextContent('1 player may cap tokens')
  expect(section).toHaveTextContent(/36.*31.*\+5/)
})

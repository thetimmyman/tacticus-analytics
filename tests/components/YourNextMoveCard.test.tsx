import { render, screen, fireEvent, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { NextMove } from '@/app/lib/briefing/types'
import YourNextMoveCard from '@/app/components/briefing/YourNextMoveCard'

vi.mock('@/app/components/navigation/ChromeLink', () => ({ ChromeLink: 'a' }))
vi.mock('@/app/components/ui/BossPortrait', () => ({
  BossPortrait: () => null
}))

const move: NextMove = {
  state: 'attack',
  headline: 'Attack Magnus now',
  detail: 'Spend a token now.',
  target: {
    displayName: 'Magnus',
    name: 'Magnus',
    levelCode: 'L4',
    encounterId: 0,
    hpPercentage: 0.2
  },
  reasonCodes: ['main_alive', 'token_available', 'best_target_now'],
  confidence: 'high',
  primaryAction: { label: 'Open encounter', href: '/boss?season=112' },
  basis: ['2 / 3 tokens', 'caps in 2h'],
  sourceTimestamps: {},
  economy: {
    currentValue: 420000,
    comparison: {
      displayName: 'Mortarion',
      levelCode: 'L5',
      value: 360000,
      etaLabel: '~3h',
      etaSource: 'history',
      afterCap: true
    }
  }
}
const comparison = () =>
  screen.queryByRole('group', { name: 'Your average damage per token' })
describe('Next move card', () => {
  it('keeps the action and confidence visible and makes its evidence available on request', () => {
    render(<YourNextMoveCard move={move} />)
    expect(
      screen.getByRole('link', { name: 'Open encounter' })
    ).toHaveAttribute('href', '/boss?season=112')
    expect(screen.getByText('High confidence')).toBeVisible()
    expect(screen.getByText('<1% HP')).toBeVisible()
    const history = within(comparison()!)
    expect(history.getByText('420,000')).toBeVisible()
    expect(history.getByText('360,000')).toBeVisible()
    expect(history.getByText(/Mortarion/)).toBeVisible()
    expect(history.getByText(/~3h/)).toBeVisible()
    const why = screen.getByText('Why this move?')
    expect(why.closest('details')).not.toHaveAttribute('open')
    fireEvent.click(why.closest('summary')!)
    expect(why.closest('details')).toHaveAttribute('open')
    expect(
      screen.getByRole('list', { name: 'Decision check' })
    ).toHaveTextContent('Main boss is up')
    expect(screen.getByText(/2 \/ 3 tokens/)).toBeVisible()
    expect(screen.getByText(/after your token cap/i)).toBeVisible()
  })
  it('shows a real zero and omits a missing baseline or a prime comparison', () => {
    const view = render(
      <YourNextMoveCard
        move={{ ...move, economy: { ...move.economy!, currentValue: 0 } }}
      />
    )
    expect(within(comparison()!).getByText('0')).toBeVisible()
    view.rerender(
      <YourNextMoveCard
        move={{ ...move, economy: { ...move.economy!, currentValue: null } }}
      />
    )
    expect(comparison()).toBeNull()
    view.rerender(
      <YourNextMoveCard
        move={{ ...move, target: { ...move.target!, encounterId: 2 } }}
      />
    )
    expect(comparison()).toBeNull()
  })
  it('keeps the visible reason without adding an empty disclosure when a profile is missing', () => {
    render(
      <YourNextMoveCard
        move={{
          state: 'setup_required',
          headline: 'Set up your profile',
          detail: 'Link your character to continue.',
          reasonCodes: ['profile_unclaimed'],
          confidence: 'low',
          sourceTimestamps: {},
          basis: []
        }}
      />
    )
    expect(screen.getByText('Link your character to continue.')).toBeVisible()
    expect(screen.queryByText('Why this move?')).toBeNull()
  })

  it('omits the disclosure when only an unrenderable comparison is attached', () => {
    render(
      <YourNextMoveCard
        move={{
          ...move,
          reasonCodes: [],
          basis: [],
          economy: { ...move.economy!, currentValue: null }
        }}
      />
    )
    expect(comparison()).toBeNull()
    expect(screen.queryByText('Why this move?')).toBeNull()
  })
})

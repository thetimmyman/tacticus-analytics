import { render, screen, fireEvent } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { UpgradePathMetro } from '@/app/(dashboard)/meta-atlas/components/UpgradePathMetro'
import { METRO_FIXTURE_PROPS } from '@/app/components/ui/upgrade-path-metro.fixture'

// Both layouts render in the DOM (CSS swaps them), so every step card
// appears once per layout.
const STATES = METRO_FIXTURE_PROPS.steps.length + 1

function renderMetro() {
  render(<UpgradePathMetro {...METRO_FIXTURE_PROPS} defaultActiveIndex={1} />)
  return screen.getAllByRole('button')
}

const activeCards = (cards: HTMLElement[]) =>
  cards.filter((card) => card.getAttribute('aria-current') === 'step')

describe('UpgradePathMetro step cards: keyboard access', () => {
  it('exposes every step card as a focusable button in both layouts', () => {
    const cards = renderMetro()
    expect(cards).toHaveLength(STATES * 2)
    for (const card of cards) {
      expect(card.tabIndex).toBe(0)
    }
  })

  it('marks the active card with aria-current="step"', () => {
    const cards = renderMetro()
    expect(activeCards(cards)).toEqual([cards[1], cards[STATES + 1]])
  })

  it('activates a step card on Enter', () => {
    const cards = renderMetro()
    const target = cards[STATES - 1]!
    fireEvent.keyDown(target, { key: 'Enter' })
    expect(activeCards(cards)).toEqual([target, cards[2 * STATES - 1]])
  })

  it('activates a step card on Space', () => {
    const cards = renderMetro()
    const target = cards[0]!
    fireEvent.keyDown(target, { key: ' ' })
    expect(activeCards(cards)).toEqual([target, cards[STATES]])
  })

  it('keeps mouse selection working', () => {
    const cards = renderMetro()
    const target = cards[STATES + 2]!
    fireEvent.click(target)
    expect(activeCards(cards)).toEqual([cards[2], target])
  })
  it('keeps the starting marker anchored when another step is inspected', () => {
    render(
      <UpgradePathMetro
        {...METRO_FIXTURE_PROPS}
        defaultActiveIndex={1}
        activeBadgeLabel="My starting team"
      />
    )
    const cards = screen.getAllByRole('button')
    fireEvent.click(cards[2]!)
    expect(cards[1]!.textContent).toContain('My starting team')
    expect(cards[2]!.textContent).not.toContain('My starting team')
    expect(activeCards(cards)).toEqual([cards[2], cards[STATES + 2]])
  })
  it('leaves the selected step alone during a vertical swipe or mouse travel', () => {
    const cards = renderMetro()
    const phone = cards[1]!.parentElement!
    fireEvent.touchStart(phone, { touches: [{ clientY: 450 }] })
    fireEvent.touchEnd(phone, { changedTouches: [{ clientY: 120 }] })
    expect(activeCards(cards)).toEqual([cards[1], cards[STATES + 1]])
    fireEvent.mouseMove(cards[STATES]!.parentElement!, { clientX: 16 })
    expect(activeCards(cards)).toEqual([cards[1], cards[STATES + 1]])
  })
  it('does not invent a swap when the lineup is already the target', () => {
    render(
      <UpgradePathMetro
        {...METRO_FIXTURE_PROPS}
        steps={[]}
        targetTeam={METRO_FIXTURE_PROPS.currentTeam}
        targetDamage={METRO_FIXTURE_PROPS.currentDamage}
      />
    )
    expect(screen.getAllByRole('button')).toHaveLength(2)
    expect(screen.queryByText('+0')).toBeNull()
  })
})

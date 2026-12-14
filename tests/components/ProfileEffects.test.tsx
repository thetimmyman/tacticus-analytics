import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, render, screen, fireEvent } from '@testing-library/react'
import {
  BossEasterEgg,
  BossMessageTrigger
} from '@/app/components/ui/BossEasterEgg'
import { BossEasterEggProvider } from '@/app/components/seasonal/BossEasterEggProvider'
import { WinterThemeProvider } from '@/app/components/seasonal/WinterThemeProvider'
import { WinterThemeToggle } from '@/app/components/seasonal/WinterThemeToggle'
import { BossEasterEggToggle } from '@/app/components/seasonal/BossEasterEggToggle'

const media = vi.hoisted(() => ({ reduced: false }))
vi.mock('@/app/lib/hooks/useMediaQuery', () => ({
  useMediaQuery: (query: string) =>
    media.reduced && query.includes('reduced-motion')
}))

function Example() {
  return (
    <WinterThemeProvider>
      <BossEasterEggProvider>
        <WinterThemeToggle />
        <BossEasterEggToggle />
        <BossEasterEgg bossName="Belisarius Cawl">
          <h1>
            <BossMessageTrigger>Example boss</BossMessageTrigger>
          </h1>
          <p>Guild damage</p>
          <button>Save team</button>
        </BossEasterEgg>
      </BossEasterEggProvider>
    </WinterThemeProvider>
  )
}

describe('optional dashboard effects', () => {
  beforeEach(() => {
    localStorage.clear()
    media.reduced = false
    vi.useFakeTimers()
  })
  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
  })
  it('keeps optional vocabulary in the message and leaves the live report alone', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.4)
    render(<Example />)
    const trigger = screen.getByRole('button', { name: /Example boss/ })
    fireEvent.click(trigger)
    expect(screen.getByRole('status').textContent).toContain('ARCHMAGOS CAWL')
    expect(trigger).toHaveAttribute('aria-pressed', 'true')
    act(() => vi.advanceTimersByTime(4700))
    expect(screen.getByText('Guild damage')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Save team' })).toBeTruthy()
    act(() => vi.advanceTimersByTime(10000))
    expect(screen.queryByRole('status')).toBeNull()
    expect(trigger).toHaveAttribute('aria-pressed', 'false')
  })
  it('closes on Escape or disabling, while leaving the main title in place', () => {
    render(<Example />)
    const trigger = screen.getByRole('button', { name: /Example boss/ })
    fireEvent.click(trigger)
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(screen.queryByRole('status')).toBeNull()
    fireEvent.click(trigger)
    expect(screen.getByRole('status')).toBeTruthy()
    fireEvent.click(screen.getByRole('switch', { name: 'Boss Easter Eggs' }))
    expect(screen.queryByRole('status')).toBeNull()
    expect(screen.queryByRole('button', { name: /Example boss/ })).toBeNull()
    expect(screen.getByRole('heading', { name: /Example boss/ })).toBeTruthy()
  })
  it('pauses winter and boss effects for reduced motion without losing preferences', () => {
    const { rerender } = render(<Example />)
    const snow = screen.getByRole('switch', { name: /Winter Wonderland/ })
    fireEvent.click(snow)
    expect(document.querySelector('.winter-theme-overlay')).toBeTruthy()
    media.reduced = true
    rerender(<Example />)
    expect(document.querySelector('.winter-theme-overlay')).toBeNull()
    expect(screen.queryByRole('button', { name: /Example boss/ })).toBeNull()
    expect(snow).toHaveAttribute('aria-checked', 'true')
    media.reduced = false
    rerender(<Example />)
    expect(document.querySelector('.winter-theme-overlay')).toBeTruthy()
    expect(screen.getByRole('button', { name: /Example boss/ })).toBeTruthy()
  })
})

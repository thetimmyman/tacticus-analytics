import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import type {
  ServiceName,
  ServiceStatus
} from '@/app/contexts/ServiceHealthContext'

type Health = {
  overall: ServiceStatus
  isLoading: boolean
  degraded: ServiceName[]
  unavailable: ServiceName[]
}

let health: Health
const refresh = vi.fn()

vi.mock('@/app/contexts/ServiceHealthContext', () => ({
  useServiceHealth: () => ({
    overall: health.overall,
    isLoading: health.isLoading,
    refresh,
    getDegradedServices: () => health.degraded,
    getUnavailableServices: () => health.unavailable
  })
}))

import { ServiceHealthBanner } from '@/app/components/status/ServiceHealthBanner'

const healthy: Health = {
  overall: 'healthy',
  isLoading: false,
  degraded: [],
  unavailable: []
}
const degraded: Health = {
  overall: 'degraded',
  isLoading: false,
  degraded: ['circuits'],
  unavailable: []
}
const unavailable: Health = {
  overall: 'unavailable',
  isLoading: false,
  degraded: [],
  unavailable: ['database']
}

describe('ServiceHealthBanner', () => {
  beforeEach(() => {
    window.sessionStorage.clear()
    refresh.mockReset()
    health = healthy
  })

  it('renders nothing while the dependencies are healthy', () => {
    const { container } = render(<ServiceHealthBanner />)
    expect(container.textContent).toBe('')
  })

  it('renders nothing while the first health check is still loading', () => {
    health = { ...degraded, isLoading: true }
    const { container } = render(<ServiceHealthBanner />)
    expect(container.textContent).toBe('')
  })

  it('says in plain words what is affected, as a polite status', () => {
    health = degraded
    render(<ServiceHealthBanner />)
    const banner = screen.getByRole('status')
    expect(banner.textContent).toContain('Live data is delayed')
    expect(banner.textContent).toContain('game data')
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('does not claim live data is delayed when something else is degraded', () => {
    health = { ...degraded, degraded: ['calculations'] }
    render(<ServiceHealthBanner />)
    const text = screen.getByRole('status').textContent ?? ''
    expect(text).toContain('Some data may be delayed')
    expect(text).not.toContain('Live data is delayed')
  })

  it('announces an unavailable dependency as an alert with a worded cause', () => {
    health = unavailable
    render(<ServiceHealthBanner />)
    const banner = screen.getByRole('alert')
    expect(banner.textContent).toContain('Some features are unavailable')
    expect(banner.textContent).toContain('saved data')
  })

  it('lists every affected area, unavailable ones first', () => {
    health = {
      overall: 'unavailable',
      isLoading: false,
      degraded: ['circuits'],
      unavailable: ['auth']
    }
    render(<ServiceHealthBanner />)
    const text = screen.getByRole('alert').textContent ?? ''
    expect(text.indexOf('sign-in')).toBeGreaterThan(-1)
    expect(text.indexOf('sign-in')).toBeLessThan(text.indexOf('game data'))
  })

  it('does not block the page: it is a plain in-flow element, not a dialog', () => {
    health = degraded
    render(<ServiceHealthBanner />)
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(screen.queryByRole('alertdialog')).toBeNull()
  })

  it('asks the context to check again', () => {
    health = degraded
    render(<ServiceHealthBanner />)
    fireEvent.click(screen.getByRole('button', { name: 'Check again' }))
    expect(refresh).toHaveBeenCalledTimes(1)
  })

  it('stays dismissed for the session, including after a remount', () => {
    health = degraded
    const first = render(<ServiceHealthBanner />)
    fireEvent.click(screen.getByRole('button', { name: 'Dismiss' }))
    expect(screen.queryByRole('status')).toBeNull()
    first.unmount()

    render(<ServiceHealthBanner />)
    expect(screen.queryByRole('status')).toBeNull()
  })

  it('comes back when the problem gets worse after a dismissal', () => {
    health = degraded
    const { rerender } = render(<ServiceHealthBanner />)
    fireEvent.click(screen.getByRole('button', { name: 'Dismiss' }))

    health = unavailable
    rerender(<ServiceHealthBanner />)
    expect(screen.getByRole('alert')).toBeTruthy()
  })

  it('disappears on recovery and shows again for a later incident', () => {
    health = degraded
    const { rerender } = render(<ServiceHealthBanner />)
    fireEvent.click(screen.getByRole('button', { name: 'Dismiss' }))

    health = healthy
    rerender(<ServiceHealthBanner />)
    expect(screen.queryByRole('status')).toBeNull()

    health = degraded
    rerender(<ServiceHealthBanner />)
    expect(screen.getByRole('status')).toBeTruthy()
  })

  it('disappears on recovery without any dismissal', () => {
    health = degraded
    const { rerender } = render(<ServiceHealthBanner />)
    expect(screen.getByRole('status')).toBeTruthy()
    health = healthy
    rerender(<ServiceHealthBanner />)
    expect(screen.queryByRole('status')).toBeNull()
  })

  it('still works when session storage is blocked', () => {
    const blocked = vi
      .spyOn(Storage.prototype, 'getItem')
      .mockImplementation(() => {
        throw new Error('blocked')
      })
    const blockedSet = vi
      .spyOn(Storage.prototype, 'setItem')
      .mockImplementation(() => {
        throw new Error('blocked')
      })
    health = degraded
    render(<ServiceHealthBanner />)
    fireEvent.click(screen.getByRole('button', { name: 'Dismiss' }))
    expect(screen.queryByRole('status')).toBeNull()
    blocked.mockRestore()
    blockedSet.mockRestore()
  })

  it('publishes its visible top offset and clears it on scroll, dismissal, or recovery', () => {
    let rect = { top: 0, bottom: 72, height: 72 }
    const rectSpy = vi
      .spyOn(HTMLElement.prototype, 'getBoundingClientRect')
      .mockImplementation(
        () =>
          ({
            x: 0,
            y: rect.top,
            left: 0,
            right: 1024,
            width: 1024,
            ...rect,
            toJSON: () => ({})
          }) as DOMRect
      )

    try {
      health = unavailable
      const { rerender } = render(<ServiceHealthBanner />)
      expect(
        document.documentElement.style.getPropertyValue(
          '--service-health-banner-offset'
        )
      ).toBe('72px')

      rect = { top: -80, bottom: -8, height: 72 }
      fireEvent.scroll(window)
      expect(
        document.documentElement.style.getPropertyValue(
          '--service-health-banner-offset'
        )
      ).toBe('0px')

      rect = { top: 0, bottom: 68, height: 68 }
      fireEvent.scroll(window)
      expect(
        document.documentElement.style.getPropertyValue(
          '--service-health-banner-offset'
        )
      ).toBe('68px')

      fireEvent.click(screen.getByRole('button', { name: 'Dismiss' }))
      expect(
        document.documentElement.style.getPropertyValue(
          '--service-health-banner-offset'
        )
      ).toBe('')

      health = healthy
      rerender(<ServiceHealthBanner />)
      expect(
        document.documentElement.style.getPropertyValue(
          '--service-health-banner-offset'
        )
      ).toBe('')
    } finally {
      rectSpy.mockRestore()
    }
  })
})

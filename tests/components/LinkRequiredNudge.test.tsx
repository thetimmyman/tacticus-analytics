import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, render } from '@testing-library/react'
import LinkRequiredNudge from '@/app/components/auth/LinkRequiredNudge'

const highlightClasses = [
  'ring-2',
  'ring-(--primary)',
  'ring-offset-2',
  'ring-offset-(--bg-primary)'
]

describe('LinkRequiredNudge', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.useRealTimers()
    document.body.innerHTML = ''
  })

  it('highlights the target element when active', () => {
    vi.useFakeTimers()
    const scrollIntoViewMock = vi.fn()
    const target = document.createElement('div')
    Object.defineProperty(target, 'scrollIntoView', {
      value: scrollIntoViewMock,
      configurable: true
    })
    target.id = 'connected-accounts'
    document.body.appendChild(target)

    render(<LinkRequiredNudge active />)

    highlightClasses.forEach((cls) => {
      expect(target).toHaveClass(cls)
    })
    expect(scrollIntoViewMock).toHaveBeenCalledWith({
      behavior: 'smooth',
      block: 'start'
    })

    act(() => {
      vi.advanceTimersByTime(1800)
    })

    highlightClasses.forEach((cls) => {
      expect(target).not.toHaveClass(cls)
    })
  })

  it('respects reduced motion and clears the highlight if dismissed early', () => {
    vi.stubGlobal(
      'matchMedia',
      vi.fn(() => ({ matches: true }))
    )
    const target = document.createElement('div')
    target.tabIndex = -1
    target.id = 'connected-accounts'
    Object.defineProperty(target, 'scrollIntoView', {
      value: vi.fn(),
      configurable: true
    })
    document.body.appendChild(target)
    const { rerender } = render(<LinkRequiredNudge active />)
    expect(target.scrollIntoView).toHaveBeenCalledWith({
      behavior: 'instant',
      block: 'start'
    })
    expect(document.activeElement).toBe(target)
    rerender(<LinkRequiredNudge active={false} />)
    highlightClasses.forEach((cls) => expect(target).not.toHaveClass(cls))
  })
  it('does nothing when inactive', () => {
    const scrollIntoViewMock = vi.fn()
    const target = document.createElement('div')
    Object.defineProperty(target, 'scrollIntoView', {
      value: scrollIntoViewMock,
      configurable: true
    })
    target.id = 'connected-accounts'
    document.body.appendChild(target)

    render(<LinkRequiredNudge active={false} />)

    highlightClasses.forEach((cls) => {
      expect(target).not.toHaveClass(cls)
    })
    expect(scrollIntoViewMock).not.toHaveBeenCalled()
  })
})

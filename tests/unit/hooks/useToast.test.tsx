/**
 * @vitest-environment happy-dom
 * Toast theming: component tests mock useToast, so voice-wrapping is asserted only here.
 */
import { describe, it, expect, vi, afterEach } from 'vitest'
import { renderHook, act } from '@testing-library/react'
import { ToastProvider, useToast, useToastContext } from '@/app/hooks/useToast'

function setup() {
  return renderHook(() => ({ api: useToast(), ctx: useToastContext() }), {
    wrapper: ToastProvider
  })
}

const last = (r: ReturnType<typeof setup>['result']) =>
  r.current.ctx.toasts[r.current.ctx.toasts.length - 1]

describe('useToast Mechanicus theming', () => {
  it('themes an error toast description, preserving the literal message', () => {
    const { result } = setup()
    act(() =>
      result.current.api.toast.error(
        'Save failed',
        'Could not save settings',
        0
      )
    )
    const toast = last(result)
    expect(toast?.type).toBe('error')
    expect(toast?.title).toBe('Save failed') // title untouched when a body exists
    expect(toast?.description).toMatch(/^\+\+ .+ \+\+ Could not save settings$/)
    expect(toast?.description).toContain('Could not save settings')
  })

  it('themes a warning toast description', () => {
    const { result } = setup()
    act(() =>
      result.current.api.toast.warning('Heads up', 'Invalid thresholds', 0)
    )
    expect(last(result)?.description).toMatch(
      /^\+\+ .+ \+\+ Invalid thresholds$/
    )
  })

  it('themes the TITLE when an error toast has no description', () => {
    const { result } = setup()
    act(() =>
      result.current.api.toast.error('Profile setup required', undefined, 0)
    )
    const toast = last(result)
    expect(toast?.title).toMatch(/^\+\+ .+ \+\+ Profile setup required$/)
    expect(toast?.description).toBeUndefined()
  })

  it('does NOT theme success or info toasts', () => {
    const { result } = setup()
    act(() => result.current.api.toast.success('Done', 'Saved cleanly', 0))
    expect(last(result)?.description).toBe('Saved cleanly')
    act(() => result.current.api.toast.info('Note', 'For your information', 0))
    expect(last(result)?.description).toBe('For your information')
  })
})

describe('time available to read', () => {
  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  it('pauses the remaining duration for a hidden tab without restarting the whole timer', () => {
    vi.useFakeTimers()
    const visibility = vi
      .spyOn(document, 'visibilityState', 'get')
      .mockReturnValue('visible')
    const { result } = setup()
    act(() => result.current.api.toast.success('Report ready', undefined, 4000))
    act(() => vi.advanceTimersByTime(1500))
    visibility.mockReturnValue('hidden')
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'))
    })
    act(() => vi.advanceTimersByTime(18000))
    expect(last(result)?.title).toBe('Report ready')
    visibility.mockReturnValue('visible')
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'))
    })
    act(() => vi.advanceTimersByTime(2499))
    expect(last(result)?.title).toBe('Report ready')
    act(() => vi.advanceTimersByTime(1))
    expect(result.current.ctx.toasts).toEqual([])
  })

  it('keeps each countdown independent and leaves persistent notices to the reader', () => {
    vi.useFakeTimers()
    const { result } = setup()
    act(() => result.current.api.toast.info('Keep this', undefined, 0))
    act(() => result.current.api.toast.success('First'))
    act(() => vi.advanceTimersByTime(4000))
    act(() => result.current.api.toast.success('Second'))
    act(() => vi.advanceTimersByTime(1100))
    expect(result.current.ctx.toasts.map((t) => t.title)).toEqual([
      'Keep this',
      'Second'
    ])
    act(() => vi.advanceTimersByTime(10000))
    expect(result.current.ctx.toasts.map((t) => t.title)).toEqual(['Keep this'])
    act(() => result.current.api.dismissAll())
    expect(result.current.ctx.toasts).toHaveLength(0)
  })

  it('releases timers on cleanup', () => {
    vi.useFakeTimers()
    const { result, unmount } = setup()
    const before = vi.getTimerCount()
    act(() => result.current.api.toast.info('One'))
    act(() => result.current.api.toast.info('Two'))
    expect(vi.getTimerCount()).toBeGreaterThan(before)
    unmount()
    expect(vi.getTimerCount()).toBeLessThanOrEqual(before)
  })
})

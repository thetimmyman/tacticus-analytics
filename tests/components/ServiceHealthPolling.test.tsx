import { act, render } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/app/hooks/useToast', () => ({
  useToast: () => ({
    toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn() }
  })
}))

import { ServiceHealthProvider } from '@/app/contexts/ServiceHealthContext'

let hidden = false
const fetchMock = vi.fn()

const advance = (ms: number) =>
  act(async () => {
    await vi.advanceTimersByTimeAsync(ms)
  })
const show = (visible: boolean) =>
  act(async () => {
    hidden = !visible
    document.dispatchEvent(new Event('visibilitychange'))
  })

describe('health polling', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    hidden = false
    vi.spyOn(document, 'hidden', 'get').mockImplementation(() => hidden)
    fetchMock.mockReset().mockImplementation(async () =>
      Response.json({
        status: 'healthy',
        timestamp: new Date().toISOString(),
        checks: {}
      })
    )
    vi.stubGlobal('fetch', fetchMock)
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  it('asks on mount and once a minute while the tab is visible', async () => {
    render(<ServiceHealthProvider>page</ServiceHealthProvider>)
    await advance(180_000)
    expect(fetchMock).toHaveBeenCalledTimes(4)
  })

  it('stops while hidden and catches up once when shown again', async () => {
    render(<ServiceHealthProvider>page</ServiceHealthProvider>)
    await advance(60_000)
    expect(fetchMock).toHaveBeenCalledTimes(2)

    await show(false)
    await advance(600_000)
    expect(fetchMock).toHaveBeenCalledTimes(2)

    await show(true)
    expect(fetchMock).toHaveBeenCalledTimes(3)
  })

  it('does not ask again after a short switch to another tab', async () => {
    render(<ServiceHealthProvider>page</ServiceHealthProvider>)
    await advance(10_000)
    await show(false)
    await advance(5_000)
    await show(true)
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })
})

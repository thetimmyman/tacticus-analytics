import { describe, expect, vi, it, afterEach } from 'vitest'
import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { ToastProvider } from '@/app/providers/ToastProvider'
import { useToast } from '@/app/hooks/useToast'

function Example() {
  const { toast } = useToast()
  return (
    <>
      <button
        type="button"
        onClick={() => toast.success('New update', 'Saved', 5000)}
      >
        Save
      </button>
      <button
        type="button"
        onClick={() => toast.warning('No connection', 'Try again', 0)}
      >
        Warn
      </button>
    </>
  )
}

function setup() {
  vi.useFakeTimers()
  render(
    <ToastProvider>
      <Example />
    </ToastProvider>
  )
  const save = screen.getByRole('button', { name: 'Save' })
  save.focus()
  fireEvent.click(save)
  return save
}
const close = () => screen.getByRole('button', { name: 'Close notification' })
const tick = (ms: number) =>
  act(() => {
    vi.advanceTimersByTime(ms)
  })
afterEach(() => vi.useRealTimers())

describe('Notifications', () => {
  it('announces the update without stealing focus, pauses during reading and returns to the invoking control on Escape', () => {
    const save = setup()
    const region = screen.getByRole('region', { name: 'Notifications' })
    expect(save).toHaveFocus()
    expect(within(region).getByRole('list')).toHaveAttribute(
      'aria-live',
      'polite'
    )
    tick(3000)
    fireEvent.pointerEnter(region)
    tick(10000)
    expect(screen.getByText('New update')).toBeVisible()
    act(() => close().focus())
    fireEvent.pointerLeave(region)
    tick(7000)
    expect(close()).toHaveFocus()
    fireEvent.keyDown(close(), { key: 'Escape' })
    expect(save).toHaveFocus()
    expect(screen.queryByText('New update')).toBeNull()
  })

  it('waits for a dialog to close before counting down a new update', async () => {
    const modal = document.createElement('div')
    modal.setAttribute('role', 'dialog')
    modal.setAttribute('data-state', 'open')
    document.body.append(modal)
    try {
      setup()
      tick(8000)
      expect(screen.queryByRole('region', { name: 'Notifications' })).toBeNull()
      await act(async () => {
        modal.remove()
        await vi.advanceTimersByTimeAsync(0)
      })
      expect(screen.getByText('New update')).toBeVisible()
      tick(5000)
      expect(screen.queryByText('New update')).toBeNull()
    } finally {
      modal.remove()
    }
  })

  it('keeps the time left after hover and manual dismissal separate', () => {
    setup()
    const region = screen.getByRole('region', { name: 'Notifications' })
    tick(3000)
    fireEvent.pointerEnter(region)
    tick(12000)
    fireEvent.pointerLeave(region)
    tick(1999)
    expect(screen.getByText('Saved')).toBeVisible()
    tick(1)
    expect(screen.queryByText('Saved')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Warn' }))
    tick(15000)
    expect(screen.getByText(/Try again/)).toBeVisible()
    fireEvent.click(close())
    expect(screen.queryByText(/Try again/)).toBeNull()
  })

  it('lets Escape dismiss the latest update and keeps a queued notice accessible', () => {
    setup()
    fireEvent.click(screen.getByRole('button', { name: 'Warn' }))
    expect(screen.getByText('No connection')).toBeVisible()
    act(() => close().focus())
    fireEvent.keyDown(close(), { key: 'Escape' })
    expect(close()).toHaveFocus()
    expect(screen.getByText('New update')).toBeVisible()
  })
  it('focuses the next notice after dismissal and can dismiss a group in one step', () => {
    const save = setup()
    fireEvent.click(screen.getByRole('button', { name: 'Warn' }))
    fireEvent.click(save)
    expect(close()).toBeVisible()
    const more = screen.getByRole('button', { name: '2 earlier notifications' })
    expect(more).toHaveAttribute('aria-expanded', 'false')
    fireEvent.click(more)
    expect(more).toHaveAttribute('aria-expanded', 'true')
    const buttons = screen.getAllByRole('button', {
      name: 'Close notification'
    })
    expect(buttons).toHaveLength(3)
    act(() => buttons[0]!.focus())
    fireEvent.click(buttons[0]!)
    expect(buttons[1]).toHaveFocus()
    expect(screen.getByText('No connection')).toBeVisible()
    fireEvent.click(screen.getByRole('button', { name: 'Dismiss all' }))
    expect(
      screen.queryAllByRole('button', { name: 'Close notification' })
    ).toHaveLength(0)
    expect(save).toHaveFocus()
  })

  it('offsets the overlay frame by the active service health banner height', () => {
    setup()
    const region = screen.getByRole('region', { name: 'Notifications' })
    const frame = region.parentElement
    expect(frame?.className).toContain('--service-health-banner-offset')
  })
})

import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { COPY_FAILED_MESSAGE, CopyableId, shortenId } from '@tacticus/ui-kit'

const FULL = '123e4567-e89b-12d3-a456-426614174000'

function stubClipboard(writeText: (text: string) => Promise<void>) {
  Object.defineProperty(navigator, 'clipboard', {
    configurable: true,
    value: { writeText }
  })
}

describe('shortenId', () => {
  it('keeps short values whole and elides the middle of long ones', () => {
    expect(shortenId('ABC123', 16)).toBe('ABC123')
    const short = shortenId(FULL, 16)
    expect(short.length).toBeLessThanOrEqual(16)
    expect(short).toContain('…')
    expect(short.startsWith('123e4567')).toBe(true)
    expect(short.endsWith('4000')).toBe(true)
  })
})

describe('CopyableId', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => {
    cleanup()
    vi.useRealTimers()
  })

  it('shows the shortened value with the full value as its title', () => {
    stubClipboard(vi.fn().mockResolvedValue(undefined))
    render(<CopyableId value={FULL} label="player ID" />)
    const code = screen.getByTitle(FULL)
    expect(code.tagName).toBe('CODE')
    expect(code.textContent).not.toBe(FULL)
  })

  it('copies the full value, announces Copied politely, then resets after 2s', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    stubClipboard(writeText)
    render(<CopyableId value={FULL} label="player ID" />)
    const button = screen.getByRole('button', { name: 'Copy player ID' })
    const region = screen.getByRole('status')
    expect(region.getAttribute('aria-live')).toBe('polite')
    expect(region.textContent).toBe('')

    await act(async () => {
      fireEvent.click(button)
    })
    expect(writeText).toHaveBeenCalledWith(FULL)
    expect(region.textContent).toBe('Copied')

    await act(async () => {
      vi.advanceTimersByTime(2000)
    })
    expect(region.textContent).toBe('')
  })

  it('shows a visible message when the clipboard rejects', async () => {
    stubClipboard(vi.fn().mockRejectedValue(new Error('denied')))
    render(<CopyableId value={FULL} label="player ID" />)
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Copy player ID' }))
    })
    const region = screen.getByRole('status')
    expect(region.textContent).toBe(COPY_FAILED_MESSAGE)
    expect(region.className).not.toContain('sr-only')
  })

  it('is a real button reachable and operable by keyboard', () => {
    stubClipboard(vi.fn().mockResolvedValue(undefined))
    render(<CopyableId value={FULL} label="player ID" />)
    const button = screen.getByRole('button', { name: 'Copy player ID' })
    expect(button.tagName).toBe('BUTTON')
    expect(button.getAttribute('type')).toBe('button')
    expect(button.getAttribute('tabindex')).toBeNull()
    expect(button.className).toContain('h-11')
  })
})

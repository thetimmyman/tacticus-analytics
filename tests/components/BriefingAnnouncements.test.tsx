import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, fireEvent, render, screen } from '@testing-library/react'
import AnnouncementSlot from '@/app/components/briefing/AnnouncementSlot'
import {
  announcementLink,
  toAnnouncement,
  type NewsItem
} from '@/app/lib/briefing/announcement'

const carousel = vi.hoisted(() => ({
  next: vi.fn(),
  previous: vi.fn(),
  go: vi.fn()
}))
vi.mock('embla-carousel-react', () => {
  const api = {
    reInit: vi.fn(),
    scrollNext: carousel.next,
    scrollPrev: carousel.previous,
    scrollTo: carousel.go,
    selectedScrollSnap: () => 0,
    on: vi.fn(),
    off: vi.fn()
  }
  return { default: () => [vi.fn(), api] }
})

const example: NewsItem = {
  id: 'example',
  title: 'A new season',
  type: 'promo',
  description: 'Available this week',
  promoCode: 'SAMPLE-EVENT',
  href: '/events'
}
const second: NewsItem = {
  id: 'notice',
  title: 'New reports',
  type: 'announcement',
  description: 'Compare your latest results',
  href: '/recaps'
}

describe('Briefing announcements', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })
  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })

  it('offers a separate destination and confirms only completed copies', async () => {
    let resolve!: () => void
    const writeText = vi.fn(
      () =>
        new Promise<void>((finish) => {
          resolve = finish
        })
    )
    vi.stubGlobal('navigator', { clipboard: { writeText } })
    render(<AnnouncementSlot items={[example]} />)
    expect(screen.getByRole('link', { name: /A new season/ })).toHaveAttribute(
      'href',
      '/events'
    )
    expect(screen.getByText('Available this week')).toBeInTheDocument()
    const copy = screen.getByRole('button', { name: 'Copy promo code' })
    expect(copy.closest('a')).toBeNull()
    fireEvent.click(copy)
    expect(writeText).toHaveBeenCalledExactlyOnceWith('SAMPLE-EVENT')
    expect(screen.queryByText('Copied')).toBeNull()
    await act(async () => resolve())
    expect(screen.getByText('Copied')).toBeInTheDocument()
    expect(
      screen.queryByRole('button', { name: /Next announcement/ })
    ).toBeNull()
  })
  it('keeps the whole value available for manual copying when clipboard access fails', async () => {
    vi.stubGlobal('navigator', {
      clipboard: {
        writeText: vi.fn().mockRejectedValue(new Error('unavailable'))
      }
    })
    const full = 'A-LONG-PROMO-EXAMPLE-FOR-SMALL-SCREENS'
    render(<AnnouncementSlot items={[{ ...example, promoCode: full }]} />)
    fireEvent.click(screen.getByRole('button', { name: 'Copy promo code' }))
    expect(await screen.findByText(/Could not copy/)).toBeInTheDocument()
    expect(screen.queryByText('Copied')).toBeNull()
    expect(screen.getByText(full)).toBeInTheDocument()
  })
  it('keeps all eleven positions reachable with bounded controls and pauses on focus', () => {
    vi.useFakeTimers()
    render(
      <AnnouncementSlot
        items={Array.from({ length: 11 }, (_, i) => ({
          ...second,
          id: 'news-' + i,
          title: 'Entry ' + i
        }))}
      />
    )
    const picker = screen.getByRole('combobox', { name: 'Choose announcement' })
    expect(screen.getAllByRole('option')).toHaveLength(11)
    expect(screen.getAllByRole('link')).toHaveLength(1)
    fireEvent.focus(picker)
    act(() => vi.advanceTimersByTime(18000))
    expect(carousel.next).not.toHaveBeenCalled()
    fireEvent.change(picker, { target: { value: '10' } })
    expect(carousel.go).toHaveBeenCalledWith(10, false)
    fireEvent.click(screen.getByRole('button', { name: 'Play announcements' }))
    act(() => vi.advanceTimersByTime(9000))
    expect(carousel.next).toHaveBeenCalledTimes(1)
    fireEvent.click(screen.getByRole('button', { name: 'Pause announcements' }))
    act(() => vi.advanceTimersByTime(20000))
    expect(carousel.next).toHaveBeenCalledTimes(1)
  })
  it('respects reduced motion even for manual advances', () => {
    vi.useFakeTimers()
    vi.stubGlobal('matchMedia', () => ({
      matches: true,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn()
    }))
    render(<AnnouncementSlot items={[example, second]} />)
    act(() => vi.advanceTimersByTime(20000))
    expect(carousel.next).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Next announcement' }))
    expect(carousel.next).toHaveBeenCalledWith(true)
  })
  it('retires an expired promo without a page reload', () => {
    vi.useFakeTimers()
    render(
      <AnnouncementSlot
        items={[{ ...example, expiresAt: new Date(Date.now() + 1500) }, second]}
      />
    )
    expect(screen.getByText('A new season')).toBeVisible()
    act(() => vi.advanceTimersByTime(2000))
    expect(screen.queryByText('A new season')).toBeNull()
    expect(screen.getByRole('link', { name: /New reports/ })).toHaveAttribute(
      'tabindex',
      '0'
    )
    expect(
      screen.queryByRole('button', { name: 'Next announcement' })
    ).toBeNull()
  })
  it('keeps destinations and promotion details consistent with the editor', () => {
    expect(announcementLink('/events')).toEqual({
      href: '/events',
      external: false
    })
    expect(announcementLink('https://example.com/news')).toEqual({
      href: 'https://example.com/news',
      external: true
    })
    expect(announcementLink('some words')).toBeNull()
    const item = toAnnouncement({
      id: 'example',
      title: 'New season',
      description: null,
      promo_code: 'STALE',
      link_url: '',
      item_type: 'event',
      expires_at: null,
      created_at: '2026-03-01T00:00:00Z',
      starts_at: '2026-04-01T00:00:00Z'
    })
    expect(item.type).toBe('event')
    expect(item.promoCode).toBeUndefined()
    expect(item.href).toBeUndefined()
    expect(item.publishedAt).toBe(Date.parse('2026-04-01T00:00:00Z'))
  })
})

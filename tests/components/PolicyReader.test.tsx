import {
  cleanup,
  render,
  screen,
  within,
  waitFor,
  fireEvent
} from '@testing-library/react'
import { afterEach, beforeEach, describe, it, expect, vi } from 'vitest'
import { PrivacyPolicy } from '@/app/(public)/_policies/PrivacyPolicy'
import { PrivacyRights } from '@/app/(public)/_policies/PrivacyRights'
import { DoNotSell } from '@/app/(public)/_policies/DoNotSell'
import { Terms } from '@/app/(public)/_policies/Terms'

const pages = [
  [PrivacyPolicy, '/privacy', 'Privacy Policy', '2026-09-09', 11, 30],
  [
    PrivacyRights,
    '/privacy-rights',
    'Your Privacy Rights',
    '2025-10-12',
    9,
    29
  ],
  [
    DoNotSell,
    '/do-not-sell',
    'Do Not Sell My Personal Information',
    '2025-10-12',
    8,
    16
  ],
  [Terms, '/terms', 'Terms and Conditions', '2026-08-06', 14, 31]
] as const
const index = () => screen.getByRole('navigation', { name: 'On this page' })
const menu = () => screen.getByRole('button', { name: /On this page/ })

// Browsers send no hashchange for replaceState, but happy-dom sends one from a
// timer. Wait for it here, or it closes the dialog the next test has open.
async function leavePage() {
  cleanup()
  const settled =
    window.location.hash &&
    new Promise((resolve) =>
      window.addEventListener('hashchange', resolve, { once: true })
    )
  window.history.replaceState(null, '', '/')
  await settled
}

describe('Policy reading', () => {
  beforeEach(() => window.history.replaceState(null, '', '/privacy'))
  afterEach(async () => {
    vi.restoreAllMocks()
    await leavePage()
  })
  it.each(
    pages.map(([Page, path, title, updated, count, li]) => ({
      Page,
      path,
      title,
      updated,
      count,
      li
    }))
  )(
    'gives each section a destination at $path',
    ({ Page, path, title, updated, count, li }) => {
      render(<Page />)
      const article = screen.getByRole('article', { name: title })
      expect(article.querySelectorAll('li')).toHaveLength(li)
      expect(document.querySelector('time')?.dateTime).toBe(updated)
      const current = screen
        .getByRole('navigation', { name: 'Policies' })
        .querySelector('[aria-current="page"]')
      expect(current?.getAttribute('href')).toBe(path)
      const titles = within(article).getAllByRole('heading', { level: 2 })
      const links = Array.from(index().querySelectorAll('a'))
      expect(titles).toHaveLength(count)
      expect(links).toHaveLength(count)
      titles.forEach((heading, i) => {
        const id = heading.closest('section')?.id
        expect(id).toBeTruthy()
        expect(links[i]?.getAttribute('href')).toBe('#' + id)
        expect(document.querySelectorAll('#' + id)).toHaveLength(1)
      })
    }
  )
  it('preserves the original return links and terms disclaimer', () => {
    const { rerender } = render(<Terms />)
    expect(
      screen.getByRole('link', { name: 'Back to Sign Up' }).getAttribute('href')
    ).toBe('/auth/signup')
    expect(screen.getByText(/This is a fan-made project/)).toBeTruthy()
    rerender(<PrivacyRights />)
    expect(
      screen.getByRole('link', { name: 'Back to Home' }).getAttribute('href')
    ).toBe('/')
    rerender(<DoNotSell />)
    const link = screen.getByRole('link', { name: 'Google Analytics Opt-out' })
    expect(link.getAttribute('rel')).toContain('noopener')
    expect(link.getAttribute('target')).toBe('_blank')
  })
  it('shows email contact only as configured and waits for a reveal on the privacy policy', () => {
    const { rerender } = render(<PrivacyPolicy />)
    expect(screen.queryByRole('button', { name: /reveal email/i })).toBeNull()
    const email = 'contact@example.invalid'
    rerender(<PrivacyPolicy email={email} />)
    expect(screen.queryByText(email)).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: /reveal email/i }))
    expect(screen.getByText(email)).toBeTruthy()
    rerender(<PrivacyRights email={email} />)
    expect(screen.getByText(email)).toBeTruthy()
    rerender(<DoNotSell email={email} />)
    expect(screen.getByText(email)).toBeTruthy()
  })
  it('marks the last section at the end of a short page and respects explicit links there', async () => {
    const names = [
      'california',
      'meaning',
      'status',
      'sharing',
      'analytics',
      'requests',
      'related',
      'contact'
    ]
    const step = Math.floor(window.innerHeight / 5)
    let first = 0
    vi.spyOn(document.documentElement, 'scrollHeight', 'get').mockReturnValue(
      window.innerHeight + 4 * step
    )
    vi.spyOn(window, 'scrollY', 'get').mockImplementation(() => first * step)
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(
      function (this: HTMLElement) {
        return new DOMRect(
          0,
          (names.indexOf(this.id) - first) * step,
          300,
          step
        )
      }
    )
    render(<DoNotSell />)
    const active = () =>
      index().querySelector('[aria-current=location]')?.getAttribute('href')
    expect(active()).toBe('#california')
    first = 3
    fireEvent.scroll(window)
    await waitFor(() => expect(active()).toBe('#sharing'))
    first = 4
    fireEvent.scroll(window)
    await waitFor(() => expect(active()).toBe('#contact'))
    fireEvent.click(index().querySelector('a[href="#analytics"]')!)
    await waitFor(() => expect(active()).toBe('#analytics'))
  })
  it('returns keyboard focus on Escape, closes on selection and follows section links', async () => {
    render(<PrivacyPolicy />)
    fireEvent.click(menu())
    const dialog = await screen.findByRole('dialog')
    expect(menu().getAttribute('aria-expanded')).toBe('true')
    fireEvent.keyDown(dialog, { key: 'Escape' })
    expect(menu().getAttribute('aria-expanded')).toBe('false')
    expect(document.activeElement).toBe(menu())
    fireEvent.click(menu())
    const link = (await screen.findByRole('dialog')).querySelector(
      'a[href="#retention"]'
    )!
    fireEvent.click(link)
    expect(window.location.hash).toBe('#retention')
    expect(document.activeElement?.id).toBe('retention')
    expect(menu().getAttribute('aria-expanded')).toBe('false')
  })
})

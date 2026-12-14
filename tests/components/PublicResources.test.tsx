import { fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi, afterEach } from 'vitest'
import Footer from '@/app/components/Footer'
import { PublicNav } from '@/app/components/navigation/PublicNav'

const route = vi.hoisted(() => ({ path: '/faq' }))
vi.mock('next/navigation', () => ({ usePathname: () => route.path }))
afterEach(() => {
  route.path = '/faq'
  vi.restoreAllMocks()
})

describe('Public resources', () => {
  it('opens in document order, marks the current page, and restores focus on Escape', async () => {
    const user = userEvent.setup()
    render(<PublicNav />)
    const button = screen.getByRole('button', { name: 'Resources' })
    expect(button.getAttribute('aria-expanded')).toBe('false')
    button.focus()
    await user.keyboard('{Enter}{Tab}')
    const faq = screen.getByRole('link', { name: 'FAQ' })
    expect(faq.getAttribute('aria-current')).toBe('page')
    expect(document.activeElement).toBe(faq)
    const panel = screen.getByRole('group', { name: 'Resources' })
    expect(panel.id).toBe(button.getAttribute('aria-controls'))
    expect(
      within(panel)
        .getByRole('link', { name: 'Service status' })
        .getAttribute('href')
    ).toBe('/status')
    await user.keyboard('{Escape}')
    expect(document.activeElement).toBe(button)
    expect(screen.queryByRole('group', { name: 'Resources' })).toBeNull()
  })
  it('closes when focus, the pointer or the route leaves the directory', async () => {
    const user = userEvent.setup()
    const view = render(
      <>
        <PublicNav />
        <button type="button">Outside</button>
      </>
    )
    const button = screen.getByRole('button', { name: 'Resources' })
    await user.click(button)
    fireEvent.pointerDown(document.body)
    expect(button.getAttribute('aria-expanded')).toBe('false')
    await user.click(button)
    await user.tab({ shift: true })
    expect(button.getAttribute('aria-expanded')).toBe('false')
    await user.click(button)
    route.path = '/explore'
    view.rerender(
      <>
        <PublicNav />
        <button type="button">Outside</button>
      </>
    )
    expect(button.getAttribute('aria-expanded')).toBe('false')
    for (const link of screen.getAllByRole('link', { name: 'Explore' }))
      expect(link.getAttribute('aria-current')).toBe('page')
  })
  it('keeps all community and policy pages one link away and marks new tabs', () => {
    render(<Footer />)
    const links = screen.getAllByRole('link')
    for (const path of [
      '/faq',
      '/community/roadmap',
      '/creators',
      '/support-creator',
      '/acknowledgements',
      '/status',
      '/terms',
      '/privacy',
      '/privacy-rights',
      '/do-not-sell',
      '#main-content'
    ])
      expect(
        links.filter((link) => link.getAttribute('href') === path)
      ).toHaveLength(1)
    const external = links.filter(
      (link) => link.getAttribute('target') === '_blank'
    )
    expect(external).toHaveLength(2)
    for (const link of external) {
      expect(link.getAttribute('rel')).toContain('noopener')
      expect(link.textContent).toContain('opens in a new tab')
    }
    expect(screen.getByText(/Snowprint Studios AB 2025/)).toBeTruthy()
    expect(screen.getByText(/Games Workshop Limited/)).toBeTruthy()
  })
  it('confirms copying a referral code and keeps it selectable on failure', async () => {
    const user = userEvent.setup()
    render(<Footer />)
    const copy = screen.getByRole('button', { name: 'Copy referral code' })
    const code = screen.getByText('TEN-05-BID')
    await user.click(copy)
    expect(await navigator.clipboard.readText()).toBe(code.textContent)
    expect(screen.getByRole('status').textContent).toBe('Copied')
    vi.spyOn(navigator.clipboard, 'writeText').mockRejectedValueOnce(
      new Error('Unavailable')
    )
    await user.click(copy)
    expect(screen.getByRole('status').textContent).toContain('Select the value')
    expect(screen.getByText('TEN-05-BID')).toBe(code)
  })
  it('leaves the minimal footer free of extra navigation', () => {
    render(<Footer variant="minimal" />)
    expect(screen.queryByRole('link')).toBeNull()
    expect(screen.getByText(/^v\d+\.\d+\.\d+$/)).toBeTruthy()
  })
})

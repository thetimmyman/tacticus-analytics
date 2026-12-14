import { render, screen, within, fireEvent } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ContentCreators } from '@/app/components/homepage/ContentCreators'
import { CreatorRequest } from '@/app/(public)/creators/CreatorRequest'
import { CreatorSupport } from '@/app/(public)/support-creator/CreatorSupport'
import { CommunityHeader } from '@/app/(public)/CommunityHeader'

afterEach(() => {
  vi.restoreAllMocks()
  window.localStorage.clear()
})
const search = () =>
  screen.getByRole('searchbox', { name: 'Search creators and resources' })
const category = () => screen.getByRole('combobox', { name: 'Resource type' })
const saved = () => screen.getByRole('button', { name: /^Saved/ })
const cards = () => screen.queryAllByRole('article')
const save = () => screen.getAllByRole('button', { name: /^Save / })[0]!

describe('Creator directory', () => {
  it('keeps the public catalog intact with a clear label on every external destination', () => {
    render(<ContentCreators />)
    expect(cards()).toHaveLength(27)
    const links = screen.getAllByRole('link')
    expect(links).toHaveLength(30)
    for (const link of links) {
      expect(link.getAttribute('href')).toMatch(/^https:\/\//)
      expect(link.getAttribute('rel')).toContain('noopener')
      expect(link.getAttribute('aria-label')).toContain('opens in a new tab')
    }
  })
  it('searches platforms and descriptions, narrows to a format, and restores the input on reset', async () => {
    const user = userEvent.setup()
    render(<ContentCreators />)
    await user.selectOptions(category(), 'videos')
    expect(cards().length).toBeGreaterThan(1)
    for (const card of cards())
      expect(within(card).getByRole('link', { name: /YouTube/ })).toBeTruthy()
    fireEvent.change(search(), { target: { value: ' SpAniSh ' } })
    expect(cards()).toHaveLength(1)
    await user.selectOptions(category(), 'official')
    expect(cards()).toHaveLength(0)
    await user.click(screen.getByRole('button', { name: 'Reset' }))
    expect(document.activeElement).toBe(search())
    expect(cards()).toHaveLength(27)
    fireEvent.change(search(), { target: { value: 'GitHub' } })
    expect(cards().length).toBeGreaterThan(0)
    for (const card of cards())
      expect(within(card).getByRole('link', { name: /GitHub/ })).toBeTruthy()
  })
  it('restores saved entries from this browser and returns focus when the last one is removed', async () => {
    const user = userEvent.setup()
    const view = render(<ContentCreators />)
    await user.click(save())
    view.unmount()
    render(<ContentCreators />)
    await user.click(saved())
    expect(cards()).toHaveLength(1)
    await user.click(screen.getByRole('button', { name: /^Remove / }))
    expect(cards()).toHaveLength(0)
    expect(document.activeElement).toBe(saved())
    await user.click(saved())
    expect(cards()).toHaveLength(27)
  })
  it('accepts a session-only save when storage is unavailable', async () => {
    const user = userEvent.setup()
    render(<ContentCreators />)
    vi.spyOn(window.localStorage, 'setItem').mockImplementation(() => {
      throw Error('Unavailable')
    })
    await user.click(save())
    await user.click(saved())
    expect(cards()).toHaveLength(1)
    expect(screen.getByText(/only for this visit/)).toBeTruthy()
  })
  it('shows the correct destination and current section in community navigation', () => {
    render(<CommunityHeader current="creators" title="Creators and tools" />)
    const nav = screen.getByRole('navigation', { name: 'Community' })
    expect(
      within(nav)
        .getByRole('link', { name: 'Creators' })
        .getAttribute('aria-current')
    ).toBe('page')
    expect(
      within(nav).getByRole('link', { name: 'Roadmap' }).getAttribute('href')
    ).toBe('/community/roadmap')
  })
  it('leaves drafting and delivery to the user, with a route to Discord if email is unavailable', async () => {
    const user = userEvent.setup()
    const view = render(<CreatorRequest email="" />)
    const open = () =>
      screen.getByRole('button', { name: 'Suggest a resource' })
    await user.click(open())
    expect(screen.queryByRole('form')).toBeNull()
    expect(screen.getByRole('link', { name: /Discord/ })).toBeTruthy()
    await user.keyboard('{Escape}')
    expect(document.activeElement).toBe(open())
    view.rerender(<CreatorRequest email="example@example.invalid" />)
    await user.click(open())
    const form = screen.getByRole('form', { name: 'Creator listing' })
    expect(form.getAttribute('action')).toBe('mailto:example@example.invalid')
    expect(
      screen.getByRole('button', { name: 'Open email draft' })
    ).toBeTruthy()
    await user.type(
      screen.getByRole('textbox', { name: 'Your name' }),
      'Example author'
    )
    await user.keyboard('{Escape}')
    await user.click(open())
    expect(
      (screen.getByRole('textbox', { name: 'Your name' }) as HTMLInputElement)
        .value
    ).toBe('Example author')
  })
  it('keeps both tip destinations and the free options on the page', () => {
    render(<CreatorSupport />)
    expect(
      screen.getByRole('link', { name: /Buy Me a Coffee/ }).getAttribute('href')
    ).toMatch(/^https:\/\/buymeacoffee\.com\//)
    expect(
      screen.getByRole('link', { name: /Visit Patreon/ }).getAttribute('href')
    ).toMatch(/^https:\/\/www\.patreon\.com\//)
    expect(
      screen.getByRole('button', { name: 'Copy referral code' })
    ).toBeTruthy()
    expect(screen.getByText(/All features are free/)).toBeTruthy()
    expect(document.querySelector('script,iframe')).toBeNull()
  })
})

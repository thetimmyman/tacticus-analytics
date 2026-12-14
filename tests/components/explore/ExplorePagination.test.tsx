import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
  type MockInstance
} from 'vitest'

const guild = (n: number) => ({
  guild_code: `CODE${String(n).padStart(3, '0')}`,
  guild_tag: null,
  guild_name: `Pager Guild ${String(n).padStart(2, '0')}`,
  cluster_code: 'C1',
  cluster_name: 'C1 Name',
  season: '114',
  current_gr_ranking: n,
  current_war_rank: null,
  war_rank: null,
  active_players: 10,
  total_damage: 1000,
  total_battles: 5,
  veteran_count: 0,
  top_boss_hits: [],
  votlw_champions: [],
  available_rarities: ['Mythic', 'Legendary', 'Epic'],
  explore_privacy_mode: 'public'
})

// 90 guilds at 20 per page: five pages, enough to show both gap markers.
const GUILDS = Array.from({ length: 90 }, (_, i) => guild(i + 1))

// One stable array: a fresh [] on every render re-runs the hook effects forever.
const NO_GUILDS: ReturnType<typeof guild>[] = []
const source = vi.hoisted(() => ({
  loading: false,
  empty: false,
  guilds: null as ReturnType<typeof guild>[] | null
}))

vi.mock('@/app/(public)/explore/hooks/useGuildData', () => ({
  useGuildData: () => ({
    guilds: source.empty ? NO_GUILDS : (source.guilds ?? GUILDS),
    loading: source.loading,
    refreshing: false,
    lastRefreshed: null,
    handleManualRefresh: () => {}
  })
}))

import ExploreContent from '@/app/(public)/explore/ExploreContent'

const results = (page: number, of: number) =>
  screen.getByRole('region', { name: `Guilds, page ${page} of ${of}` })

describe('Explore pager moves the reader to the new page', () => {
  let scrollIntoView: MockInstance<Element['scrollIntoView']>
  beforeEach(() => {
    source.loading = false
    source.empty = false
    source.guilds = null
    scrollIntoView = vi
      .spyOn(Element.prototype, 'scrollIntoView')
      .mockImplementation(() => {})
  })
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('keeps the first visible record when the visitor changes page size', async () => {
    const user = userEvent.setup()
    render(<ExploreContent />)
    await user.click(screen.getByRole('button', { name: 'Page 3' }))
    const size = screen.getByRole('combobox', { name: 'Guilds per page' })
    expect((size as HTMLSelectElement).disabled).toBe(false)
    await user.selectOptions(size, '10')
    expect(screen.getByText('Showing 41-50 of 90 guilds')).toBeTruthy()
    await user.selectOptions(size, '100')
    expect(
      screen.getByRole('combobox', { name: 'Guilds per page' })
    ).toBeTruthy()
    expect(screen.getByText('Showing 1-90 of 90 guilds')).toBeTruthy()
  })
  it('compares the first three on this page and recovers focus when the dialog ends', async () => {
    const user = userEvent.setup()
    render(<ExploreContent />)
    await user.click(screen.getByRole('button', { name: 'Next page' }))
    await user.click(screen.getByRole('button', { name: 'Compare first 3' }))
    const panel = await screen.findByRole('dialog', {
      name: 'Guild comparison'
    })
    expect(panel.textContent).toContain('Pager Guild 21')
    expect(panel.textContent).toContain('Pager Guild 23')
    expect(panel.textContent).not.toContain('Pager Guild 01')
    await user.keyboard('{Escape}')
    expect(document.activeElement).toBe(
      screen.getByRole('button', { name: 'Compare 3 guilds' })
    )
    await user.keyboard('{Enter}')
    await user.click(
      screen.getByRole('button', {
        name: 'Remove Pager Guild 21 from comparison'
      })
    )
    await user.click(
      screen.getByRole('button', {
        name: 'Remove Pager Guild 22 from comparison'
      })
    )
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(document.activeElement).toBe(
      screen.getByRole('button', { name: 'Clear' })
    )
    await user.keyboard('{Enter}')
    expect(document.activeElement).toBe(results(2, 5))
  })

  it('compares across pages and drops removed snapshots', async () => {
    const user = userEvent.setup()
    const view = render(<ExploreContent />)
    await user.click(
      screen.getByRole('button', { name: 'Compare Pager Guild 01' })
    )
    await user.click(screen.getByRole('button', { name: 'Next page' }))
    await user.click(
      screen.getByRole('button', { name: 'Compare Pager Guild 21' })
    )
    await user.click(screen.getByRole('button', { name: 'Compare 2 guilds' }))
    const panel = await screen.findByRole('dialog', {
      name: 'Guild comparison'
    })
    expect(panel.textContent).toContain('Pager Guild 01')
    expect(panel.textContent).toContain('Pager Guild 21')
    source.guilds = GUILDS.slice(1)
    view.rerender(<ExploreContent />)
    expect(screen.queryByText('Pager Guild 01')).toBeNull()
    expect(screen.queryByRole('dialog')).toBeNull()
    source.guilds = GUILDS
    view.rerender(<ExploreContent />)
    expect(
      screen.queryByRole('button', { name: 'Compare 2 guilds' })
    ).toBeNull()
  })
  it('does not move focus or scroll on first render', () => {
    render(<ExploreContent />)
    expect(document.activeElement).toBe(document.body)
    expect(scrollIntoView).not.toHaveBeenCalled()
  })

  it('puts keyboard focus on the new list and scrolls it into view', async () => {
    const user = userEvent.setup()
    render(<ExploreContent />)
    expect(screen.getByText('Pager Guild 01')).toBeTruthy()

    screen.getByRole('button', { name: /^next page$/i }).focus()
    await user.keyboard('{Enter}')

    expect(screen.getByText('Pager Guild 21')).toBeTruthy()
    expect(document.activeElement).toBe(results(2, 5))
    expect(scrollIntoView).toHaveBeenCalledTimes(1)
    // A div takes script focus in a real browser only with a tabindex.
    expect(results(2, 5).getAttribute('tabindex')).toBe('-1')
  })

  it('keeps focus on the list when Next disables itself on the last page', async () => {
    const user = userEvent.setup()
    render(<ExploreContent />)
    await user.click(screen.getByRole('button', { name: /^page 3$/i }))
    await user.click(screen.getByRole('button', { name: /^page 5$/i }))
    expect(document.activeElement).toBe(results(5, 5))
    expect(
      (
        screen.getByRole('button', {
          name: /^next page$/i
        }) as HTMLButtonElement
      ).disabled
    ).toBe(true)
    // Last-page Next press that used to drop focus to the document body.
    await user.click(screen.getByRole('button', { name: /^previous page$/i }))
    await user.click(screen.getByRole('button', { name: /^next page$/i }))
    expect(document.activeElement).toBe(results(5, 5))
  })

  it('keeps focus on the list when the page-1 shortcut unmounts', async () => {
    const user = userEvent.setup()
    render(<ExploreContent />)
    await user.click(screen.getByRole('button', { name: /^page 3$/i }))
    await user.click(screen.getByRole('button', { name: /^page 5$/i }))
    await user.click(screen.getByRole('button', { name: /^page 4$/i }))
    // Page 4: the "1" shortcut is separate from the pages around the current one.
    const shortcut = screen.getByRole('button', { name: /^page 1$/i })
    shortcut.focus()
    await user.keyboard('{Enter}')
    expect(screen.getByText('Pager Guild 01')).toBeTruthy()
    expect(document.activeElement).toBe(results(1, 5))
  })

  it('announces the page in the list name, including the one-page case', async () => {
    const user = userEvent.setup()
    render(<ExploreContent />)
    expect(results(1, 5)).toBeTruthy()
    await user.type(
      screen.getByRole('textbox', { name: /search guilds/i }),
      'Guild 4'
    )
    await waitFor(() =>
      expect(screen.getByRole('region', { name: 'Guilds' })).toBeTruthy()
    )
  })

  it('does not take focus from the search box when a filter resets the page', async () => {
    const user = userEvent.setup()
    render(<ExploreContent />)
    await user.click(screen.getByRole('button', { name: /^next page$/i }))
    expect(results(2, 5)).toBeTruthy()
    scrollIntoView.mockClear()

    const search = screen.getByRole('textbox', { name: /search guilds/i })
    await user.type(search, 'Guild 4')
    // The reset to page 1 renders a moment after the list narrows: wait for it,
    // or a late focus move would not be seen.
    await waitFor(() => expect(screen.getByText('Pager Guild 41')).toBeTruthy())
    expect(screen.getByRole('region', { name: 'Guilds' })).toBeTruthy()
    expect(document.activeElement).toBe(search)
    expect(scrollIntoView).not.toHaveBeenCalled()
  })

  it('does nothing when the current page is chosen again, and arms nothing later', async () => {
    const user = userEvent.setup()
    render(<ExploreContent />)
    await user.click(screen.getByRole('button', { name: /^next page$/i }))
    scrollIntoView.mockClear()

    const current = screen.getByRole('button', { name: /^page 2$/i })
    await user.click(current)
    expect(document.activeElement).toBe(current)
    expect(scrollIntoView).not.toHaveBeenCalled()

    // The no-op press must not leave a pending focus move for a later,
    // filter-driven page reset.
    const search = screen.getByRole('textbox', { name: /search guilds/i })
    await user.type(search, 'Guild 4')
    // The reset to page 1 renders a moment after the list narrows: wait for it,
    // or a late focus move would not be seen.
    await waitFor(() => expect(screen.getByText('Pager Guild 41')).toBeTruthy())
    expect(screen.getByRole('region', { name: 'Guilds' })).toBeTruthy()
    expect(document.activeElement).toBe(search)
    expect(scrollIntoView).not.toHaveBeenCalled()
  })

  it('shows the position as text for phones, where the numbered row is hidden', async () => {
    const user = userEvent.setup()
    render(<ExploreContent />)
    expect(screen.getByText('Page 1 of 5')).toBeTruthy()
    await user.click(screen.getByRole('button', { name: /^next page$/i }))
    expect(screen.getByText('Page 2 of 5')).toBeTruthy()
  })

  it('keeps the no-results message inside the named list', async () => {
    source.empty = true
    render(<ExploreContent />)
    const list = screen.getByRole('region', { name: 'Guilds' })
    expect(list.textContent).toMatch(/no guilds found/i)
  })

  it('marks the list busy while the first read is still loading', () => {
    source.empty = true
    source.loading = true
    render(<ExploreContent />)
    expect(
      screen.getByRole('region', { name: 'Guilds' }).getAttribute('aria-busy')
    ).toBe('true')
  })

  it('shows all 20 cards on page 1 when a 21-guild list shrinks to 20 on page 2', async () => {
    const user = userEvent.setup()
    source.guilds = Array.from({ length: 21 }, (_, i) => guild(i + 1))
    const { rerender } = render(<ExploreContent />)

    await user.click(screen.getByRole('button', { name: /^next page$/i }))
    expect(results(2, 2)).toBeTruthy()
    expect(screen.getByText('Pager Guild 21')).toBeTruthy()
    expect(screen.getByText('Showing 21-21 of 21 guilds')).toBeTruthy()

    source.guilds = Array.from({ length: 20 }, (_, i) => guild(i + 1))
    rerender(<ExploreContent />)

    expect(screen.getByRole('region', { name: 'Guilds' })).toBeTruthy()
    expect(screen.getByText('Pager Guild 01')).toBeTruthy()
    expect(screen.getByText('Pager Guild 20')).toBeTruthy()
    expect(screen.queryByText('Pager Guild 21')).toBeNull()
    expect(screen.queryByText(/no guilds found/i)).toBeNull()
    expect(
      screen.queryByRole('navigation', { name: /guild list pages/i })
    ).toBeNull()
  })

  it('clamps page 3 to page 2 with matching range and label when 41 guilds shrink to 40', async () => {
    const user = userEvent.setup()
    source.guilds = Array.from({ length: 41 }, (_, i) => guild(i + 1))
    const { rerender } = render(<ExploreContent />)

    await user.click(screen.getByRole('button', { name: /^page 3$/i }))
    expect(results(3, 3)).toBeTruthy()
    expect(screen.getByText('Pager Guild 41')).toBeTruthy()

    source.guilds = Array.from({ length: 40 }, (_, i) => guild(i + 1))
    rerender(<ExploreContent />)

    expect(results(2, 2)).toBeTruthy()
    expect(screen.getByText('Showing 21-40 of 40 guilds')).toBeTruthy()
    expect(screen.getByText('Page 2 of 2')).toBeTruthy()
    expect(screen.getByText('Pager Guild 21')).toBeTruthy()
    expect(screen.getByText('Pager Guild 40')).toBeTruthy()
    expect(screen.queryByText('Pager Guild 41')).toBeNull()
    expect(
      screen
        .getByRole('button', { name: /^page 2$/i })
        .getAttribute('aria-current')
    ).toBe('page')
  })

  it('retains page 2 when a 21-guild refresh still has 21 entries', async () => {
    const user = userEvent.setup()
    source.guilds = Array.from({ length: 21 }, (_, i) => guild(i + 1))
    const { rerender } = render(<ExploreContent />)

    await user.click(screen.getByRole('button', { name: /^next page$/i }))
    expect(results(2, 2)).toBeTruthy()
    expect(screen.getByText('Pager Guild 21')).toBeTruthy()

    source.guilds = Array.from({ length: 21 }, (_, i) => guild(i + 1))
    rerender(<ExploreContent />)

    expect(results(2, 2)).toBeTruthy()
    expect(screen.getByText('Pager Guild 21')).toBeTruthy()
    expect(screen.getByText('Showing 21-21 of 21 guilds')).toBeTruthy()
  })

  it('keeps the corrected page 1 when a 21-to-20 shrink is followed by growth back to 21', async () => {
    const user = userEvent.setup()
    source.guilds = Array.from({ length: 21 }, (_, i) => guild(i + 1))
    const { rerender } = render(<ExploreContent />)

    await user.click(screen.getByRole('button', { name: /^next page$/i }))
    expect(results(2, 2)).toBeTruthy()

    source.guilds = Array.from({ length: 20 }, (_, i) => guild(i + 1))
    rerender(<ExploreContent />)
    expect(screen.getByRole('region', { name: 'Guilds' })).toBeTruthy()
    expect(screen.getByText('Pager Guild 01')).toBeTruthy()

    source.guilds = Array.from({ length: 21 }, (_, i) => guild(i + 1))
    rerender(<ExploreContent />)

    expect(results(1, 2)).toBeTruthy()
    expect(screen.getByText('Showing 1-20 of 21 guilds')).toBeTruthy()
    expect(screen.getByText('Pager Guild 01')).toBeTruthy()
    expect(screen.queryByText('Pager Guild 21')).toBeNull()
  })

  it('lands on a valid page after an empty failure reload recovers on retry', async () => {
    const user = userEvent.setup()
    source.guilds = Array.from({ length: 41 }, (_, i) => guild(i + 1))
    const { rerender } = render(<ExploreContent />)

    await user.click(screen.getByRole('button', { name: /^page 3$/i }))
    expect(results(3, 3)).toBeTruthy()

    // Simulated failed reload empties the list cleanly
    source.guilds = NO_GUILDS
    rerender(<ExploreContent />)
    expect(screen.getByRole('region', { name: 'Guilds' }).textContent).toMatch(
      /no guilds found/i
    )

    // Retry returns 40 guilds -> lands cleanly on valid page 1
    source.guilds = Array.from({ length: 40 }, (_, i) => guild(i + 1))
    rerender(<ExploreContent />)

    expect(results(1, 2)).toBeTruthy()
    expect(screen.getByText('Showing 1-20 of 40 guilds')).toBeTruthy()
    expect(screen.getByText('Pager Guild 01')).toBeTruthy()
  })

  it('preserves keyboard focus without scrolling when a background shrink clamps the page', async () => {
    const user = userEvent.setup()
    source.guilds = Array.from({ length: 41 }, (_, i) => guild(i + 1))
    const { rerender } = render(<ExploreContent />)

    await user.click(screen.getByRole('button', { name: /^page 3$/i }))
    expect(results(3, 3)).toBeTruthy()
    scrollIntoView.mockClear()

    const search = screen.getByRole('textbox', { name: /search guilds/i })
    search.focus()
    expect(document.activeElement).toBe(search)

    source.guilds = Array.from({ length: 40 }, (_, i) => guild(i + 1))
    rerender(<ExploreContent />)

    expect(results(2, 2)).toBeTruthy()
    expect(screen.getByText('Showing 21-40 of 40 guilds')).toBeTruthy()
    expect(document.activeElement).toBe(search)
    expect(scrollIntoView).not.toHaveBeenCalled()
  })

  it('resets to page 1 when a filter from page 5 leaves multiple fewer pages', async () => {
    const user = userEvent.setup()
    source.guilds = Array.from({ length: 90 }, (_, i) => ({
      ...guild(i + 1),
      cluster_code: i < 30 ? 'C2' : 'C1',
      cluster_name: i < 30 ? 'C2 Name' : 'C1 Name'
    }))
    render(<ExploreContent />)

    await user.click(screen.getByRole('button', { name: /^page 3$/i }))
    await user.click(screen.getByRole('button', { name: /^page 5$/i }))
    expect(results(5, 5)).toBeTruthy()
    scrollIntoView.mockClear()

    const clusterSelect = screen.getByRole('combobox', { name: /cluster/i })
    await user.selectOptions(clusterSelect, 'C2')

    expect(results(1, 2)).toBeTruthy()
    expect(screen.getByText('Showing 1-20 of 30 guilds')).toBeTruthy()
    expect(screen.getByText('Pager Guild 01')).toBeTruthy()
    expect(screen.queryByText('Pager Guild 21')).toBeNull()
    expect(document.activeElement).toBe(clusterSelect)
    expect(scrollIntoView).not.toHaveBeenCalled()
  })
})

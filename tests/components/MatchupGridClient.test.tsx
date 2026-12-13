import { afterEach, describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import MatchupGridClient from '@/app/(dashboard)/war-room/matchups/MatchupGridClient'
import { TEST_SNAPSHOT } from '@/app/lib/war/meta-insights/meta-insights.fixture'

const WITH_GAP = {
  ...TEST_SNAPSHOT,
  matchups: { ...TEST_SNAPSHOT.matchups, Orks: { GSC: [60, 90] } }
}

function renderPage(response: Response | Error, defense?: string) {
  const fetchMock = vi.fn()
  if (response instanceof Error) fetchMock.mockRejectedValue(response)
  else fetchMock.mockResolvedValue(response)
  vi.stubGlobal('fetch', fetchMock)
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } }
  })
  return render(
    <QueryClientProvider client={client}>
      <MatchupGridClient raidSeason="112" initialDefense={defense} />
    </QueryClientProvider>
  )
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' }
  })

afterEach(() => vi.unstubAllGlobals())

describe('MatchupGridClient', () => {
  it('shows a loading status first', () => {
    renderPage(new Response(new ReadableStream()))
    expect(
      screen.getByRole('status', { name: 'Loading matchup data' })
    ).toBeTruthy()
  })

  it('explains the source without assuming import history when the snapshot is missing', async () => {
    renderPage(json({ snapshot: null }))
    expect(await screen.findByText('No matchup data yet')).toBeTruthy()
    expect(screen.getByText(/officers import/)).toBeTruthy()
  })

  it('reports an unavailable read as an error, not as empty', async () => {
    renderPage(json({}, 500))
    expect(await screen.findByRole('alert')).toBeTruthy()
    expect(screen.queryByText('No matchup data yet')).toBeNull()
  })

  it('prints rates and sample counts, and labels low-sample cells in words', async () => {
    renderPage(json({ snapshot: WITH_GAP }))
    const table = await screen.findByRole('table')
    const row = within(table).getByRole('row', { name: /Mech/ })
    await waitFor(() => expect(row.textContent).toContain('71%'))
    expect(row.textContent).toContain('n 1,000')
    expect(row.textContent).toContain('67%')
    const thin = within(table).getByRole('row', { name: /Orks/ })
    expect(thin.textContent).toContain('n 90')
    expect(thin.textContent).toContain('low sample')
    expect(row.textContent).not.toContain('low sample')
  })

  it('opens the linked defense, preserves a blank pair and carries the season to shared teams', async () => {
    const user = userEvent.setup()
    renderPage(json({ snapshot: WITH_GAP }), 'CRIMJ')
    const defense = (await screen.findByLabelText(
      'Defending team type'
    )) as HTMLSelectElement
    expect(defense.value).toBe('CRIMJ')
    const attack = screen.getByLabelText(
      'Attacking team type'
    ) as HTMLSelectElement
    expect(attack.value).toBe('GSC')
    const teams = screen.getByRole('link', { name: 'Your teams' })
    expect(teams.getAttribute('href')).toBe(
      '/war-room?season=112&view=matchups&defense=CRIMJ'
    )
    await user.selectOptions(attack, 'Orks')
    const current = within(screen.getByRole('table')).getByRole('button', {
      pressed: true
    })
    expect(current.textContent).toContain('Fewer than 60 battles')
    await user.click(current)
    const dialog = await screen.findByRole('dialog')
    expect(dialog.textContent).toContain('No reported rate')
    expect(dialog.textContent).not.toContain('0% clear')
    await user.keyboard('{Escape}')
    await user.selectOptions(defense, 'GSC')
    expect(teams.getAttribute('href')).toContain('defense=GSC')
  })
  it('exposes one keyboard stop for the matrix and moves along both axes', async () => {
    const user = userEvent.setup()
    renderPage(json({ snapshot: WITH_GAP }))
    const table = within(await screen.findByRole('table'))
    const active = table.getByRole('button', { pressed: true })
    expect(active.tabIndex).toBe(0)
    expect(
      table.getAllByRole('button').filter((b) => b.tabIndex === 0)
    ).toHaveLength(1)
    active.focus()
    await user.keyboard('{ArrowRight}{ArrowUp}')
    const moved = table.getByRole('button', { pressed: true })
    expect(document.activeElement).toBe(moved)
    expect(moved.textContent).toContain('67%')
    await user.keyboard('{Enter}')
    const dialog = await screen.findByRole('dialog')
    expect(dialog.textContent).toContain('Mech')
    expect(dialog.textContent).toContain('CRIMJ')
    expect(dialog.textContent).toContain('67 clears')
    expect(dialog.textContent).toContain('33 holds')
    await user.keyboard('{Escape}')
    await waitFor(() => expect(document.activeElement).toBe(moved))
  })
  it('keeps a measured zero and a small sample visible in the defense list', async () => {
    const user = userEvent.setup()
    renderPage(
      json({
        snapshot: { ...TEST_SNAPSHOT, matchups: { Example: { Test: [0, 67] } } }
      })
    )
    const list = await screen.findByRole('list', {
      name: 'Attacks against Test'
    })
    const only = within(list).getByRole('button')
    expect(only.textContent).toContain('0%')
    expect(only.textContent).toMatch(/low sample/i)
    await user.click(only)
    const dialog = await screen.findByRole('dialog')
    expect(dialog.textContent).toContain('0 clears')
    expect(dialog.textContent).toContain('67 holds')
  })
  it('lists one attacker type at a time for phones, with a missing pair left blank', async () => {
    renderPage(json({ snapshot: WITH_GAP }))
    const select = await screen.findByLabelText('Attacking team type')
    expect(select).toBeTruthy()
    expect(screen.getAllByText(/Fewer than 60 battles/).length).toBeGreaterThan(
      0
    )
  })
})

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { MyAttack, MyAttacksPage } from '@/app/lib/war/my-attacks'

vi.mock('@/app/lib/catalogs/heroes', () => ({
  useHeroCatalog: () => ({ data: undefined })
}))

import MyWarClient from '@/app/(dashboard)/wars/my-war/MyWarClient'

function attack(n: number, extra: Partial<MyAttack> = {}): MyAttack {
  return {
    id: `a${n}`,
    warId: `war-${n}`,
    opponentGuildName: `Opponents ${n}`,
    zoneType: null,
    time: `2026-02-0${n}T10:00:00.000Z`,
    outcome: 'win',
    score: 100 * n,
    attackerUnits: [{ id: 'alphaHero', name: 'Alpha Hero', shortCode: 'AH' }],
    defenderUnits: [],
    defenderName: null,
    ...extra
  }
}

function page(
  attacks: MyAttack[],
  extra: Partial<MyAttacksPage> = {}
): MyAttacksPage {
  return { linked: true, attacks, hasMore: false, ...extra }
}

function respondWith(...responses: Array<Response | Error>) {
  const fetchMock = vi.fn()
  for (const r of responses) {
    if (r instanceof Error) fetchMock.mockRejectedValueOnce(r)
    else fetchMock.mockResolvedValueOnce(r)
  }
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' }
  })

function renderPage() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } }
  })
  return render(
    <QueryClientProvider client={client}>
      <MyWarClient />
    </QueryClientProvider>
  )
}

describe('MyWarClient', () => {
  beforeEach(() => {
    vi.unstubAllGlobals()
  })
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('announces loading while the first page is in flight', () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() => new Promise(() => {}))
    )
    renderPage()
    expect(
      screen.getByRole('status', { name: 'Loading your attacks' })
    ).toBeTruthy()
  })

  it('lists attacks in the order the server sent them, in table and cards', async () => {
    respondWith(json(page([attack(3), attack(2), attack(1)])))
    renderPage()
    await screen.findAllByText('vs Opponents 3')

    const order = (root: HTMLElement) =>
      Array.from(root.querySelectorAll('a[href^="/wars/war-"]')).map(
        (a) => a.textContent
      )
    const expected = ['vs Opponents 3', 'vs Opponents 2', 'vs Opponents 1']
    expect(order(screen.getByTestId('datatable-mobile-cards'))).toEqual(
      expected
    )
    expect(order(screen.getByRole('table'))).toEqual(expected)
    // The order is the server's: no sort control may reshuffle it.
    expect(screen.queryByTestId('datatable-mobile-sort')).toBeNull()
  })

  it('states the outcome in words, not only colour', async () => {
    respondWith(
      json(
        page([
          attack(2, { outcome: 'loss' }),
          attack(1, { outcome: 'unknown', score: null })
        ])
      )
    )
    renderPage()
    await screen.findAllByText('Loss')
    expect(screen.getAllByText('Not recorded').length).toBeGreaterThan(0)
  })

  it('says there are no attacks when the read succeeded and was empty', async () => {
    respondWith(json(page([])))
    renderPage()
    expect(
      (await screen.findAllByText('No recorded attacks yet')).length
    ).toBeGreaterThan(0)
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('shows an unavailable alert, not an empty history, when the read fails', async () => {
    respondWith(json({ error: 'x' }, 500))
    renderPage()
    const alert = await screen.findByRole('alert')
    expect(alert.textContent).toContain('could not be loaded')
    expect(screen.queryByText('No recorded attacks yet')).toBeNull()
  })

  it('retries after a failure', async () => {
    const fetchMock = respondWith(
      json({ error: 'x' }, 500),
      json(page([attack(1)]))
    )
    renderPage()
    fireEvent.click(await screen.findByRole('button', { name: /try again/i }))
    await screen.findAllByText('vs Opponents 1')
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })

  it('asks an unlinked caller to link a profile', async () => {
    respondWith(json({ linked: false, attacks: [], hasMore: false }))
    renderPage()
    await screen.findByText('Link your player profile to see your attacks')
    expect(screen.getByRole('link', { name: 'Open profile' })).toBeTruthy()
  })

  it('loads the next page from where the last one ended and drops repeats', async () => {
    const fetchMock = respondWith(
      json(page([attack(3), attack(2)], { hasMore: true })),
      json(page([attack(2), attack(1)]))
    )
    renderPage()
    await screen.findAllByText('vs Opponents 3')
    fireEvent.click(screen.getByRole('button', { name: 'Load more' }))
    await screen.findAllByText('vs Opponents 1')

    expect(String(fetchMock.mock.calls[1]![0])).toContain('offset=2')
    await waitFor(() =>
      expect(screen.getAllByText('vs Opponents 2')).toHaveLength(2)
    )
    expect(screen.queryByRole('button', { name: 'Load more' })).toBeNull()
  })
})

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
  it('shows wins over known results even when filtering individual losses', async () => {
    respondWith(
      json(
        page([
          attack(3, { score: 0 }),
          attack(2, { outcome: 'loss', score: 35 }),
          attack(1, { outcome: 'unknown', score: null })
        ])
      )
    )
    renderPage()
    await screen.findAllByText('vs Opponents 3')
    const sample = screen.getByRole('region', { name: 'Attack record' })
    expect(sample).toHaveTextContent('50%')
    expect(sample).toHaveTextContent('1 win')
    expect(sample).toHaveTextContent('1 loss')
    expect(sample).toHaveTextContent('1 unknown')
    expect(sample).toHaveTextContent('35')
    expect(sample).toHaveTextContent('2 of 3 with scores')
    fireEvent.change(screen.getByRole('combobox', { name: 'Outcome' }), {
      target: { value: 'loss' }
    })
    expect(screen.getAllByText('vs Opponents 2')).toHaveLength(2)
    expect(screen.queryByText('vs Opponents 3')).toBeNull()
    expect(sample).toHaveTextContent('50%')
    expect(screen.getByRole('status')).toHaveTextContent('1 of 3 attacks')
    fireEvent.click(screen.getByRole('button', { name: 'Reset' }))
    expect(screen.getByRole('searchbox')).toHaveFocus()
  })

  it('combines unit, defender and zone search with a clear scope as more rows arrive', async () => {
    const fetch = respondWith(
      json(page([attack(2)], { hasMore: true })),
      json(
        page([
          attack(1, {
            defenderName: 'Rival',
            zoneType: 'Trenches1',
            defenderUnits: [{ id: 'beta', name: 'Beta Hero', shortCode: 'BH' }]
          })
        ])
      )
    )
    renderPage()
    const find = await screen.findByRole('searchbox')
    fireEvent.change(find, { target: { value: '  BeTa hero ' } })
    expect(screen.getByRole('status')).toHaveTextContent('0 of 1 attack')
    expect(screen.getByRole('status')).toHaveTextContent(/more available/i)
    expect(fetch).toHaveBeenCalledTimes(1)
    fireEvent.click(screen.getByRole('button', { name: 'Load more' }))
    await screen.findAllByText('vs Opponents 1')
    for (const query of ['Rival', 'left frontline', 'opponents 1']) {
      fireEvent.change(find, { target: { value: query } })
      expect(screen.queryByText('vs Opponents 2')).toBeNull()
      expect(screen.getAllByText('vs Opponents 1')).toHaveLength(2)
    }
  })

  it('keeps existing attacks through page errors and retries the failed offset', async () => {
    const read = respondWith(
      json(page([attack(2)], { hasMore: true })),
      new Error('unavailable'),
      json(page([attack(1)]))
    )
    renderPage()
    fireEvent.click(await screen.findByRole('button', { name: 'Load more' }))
    expect(await screen.findByRole('alert')).toHaveTextContent(
      /load more attacks/i
    )
    expect(screen.getAllByText('vs Opponents 2')).toHaveLength(2)
    fireEvent.click(screen.getByRole('button', { name: 'Retry page' }))
    await screen.findAllByText('vs Opponents 1')
    expect(
      read.mock.calls.map(([url]) =>
        new URL(url, 'https://example.org').searchParams.get('offset')
      )
    ).toEqual(['0', '1', '1'])
  })

  it('stops on repeated results instead of offering a button that cannot advance', async () => {
    const response = page([attack(2)], { hasMore: true })
    respondWith(json(response), json(response))
    renderPage()
    fireEvent.click(await screen.findByRole('button', { name: 'Load more' }))
    expect(await screen.findByRole('alert')).toHaveTextContent(/incomplete/i)
    expect(screen.queryByRole('button', { name: 'Load more' })).toBeNull()
    expect(screen.getAllByText('vs Opponents 2')).toHaveLength(2)
  })
  it('opens lineup details without assigning a result or points to an older attack', async () => {
    respondWith(
      json(page([attack(1, { outcome: 'unknown', score: null, time: null })]))
    )
    renderPage()
    fireEvent.click(
      (await screen.findAllByRole('button', { name: /Attack details/ }))[0]!
    )
    const dialog = await screen.findByRole('dialog')
    expect(dialog).toHaveTextContent('Alpha Hero')
    expect(dialog).toHaveTextContent('Time unavailable')
    expect(dialog).toHaveTextContent('Score unavailable')
    expect(dialog).toHaveTextContent('Not recorded')
    expect(dialog).toHaveTextContent('Lineup unavailable')
    expect(dialog).not.toHaveTextContent('Defeated')
  })
  it('can inspect the six most recent results and load earlier attacks after a long list', async () => {
    respondWith(
      json(
        page(
          Array.from({ length: 7 }, (_, i) => attack(7 - i)),
          { hasMore: true }
        )
      ),
      json(page([attack(8)]))
    )
    renderPage()
    const group = await screen.findByRole('group', {
      name: 'Latest results, newest first'
    })
    const latest = group.querySelectorAll('button')
    expect(latest).toHaveLength(6)
    fireEvent.click(latest[0]!)
    expect(await screen.findByRole('dialog')).toHaveTextContent('700 pts')
    fireEvent.click(screen.getByRole('button', { name: 'Done' }))
    fireEvent.click(screen.getByRole('button', { name: 'Load older attacks' }))
    await screen.findAllByText('vs Opponents 8')
    expect(
      screen.queryByRole('button', { name: 'Load older attacks' })
    ).toBeNull()
  })
})

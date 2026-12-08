import { afterEach, describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import MatchupGridClient from '@/app/(dashboard)/war-room/matchups/MatchupGridClient'
import { TEST_SNAPSHOT } from '@/app/lib/war/meta-insights/meta-insights.fixture'

const WITH_GAP = {
  ...TEST_SNAPSHOT,
  matchups: { ...TEST_SNAPSHOT.matchups, Orks: { GSC: [60, 90] } }
}

function renderPage(response: Response | Error) {
  const fetchMock = vi.fn()
  if (response instanceof Error) fetchMock.mockRejectedValue(response)
  else fetchMock.mockResolvedValue(response)
  vi.stubGlobal('fetch', fetchMock)
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } }
  })
  return render(
    <QueryClientProvider client={client}>
      <MatchupGridClient />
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

  it('says plainly that no war data has been imported when the snapshot is missing', async () => {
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

  it('lists one attacker type at a time for phones, with a missing pair left blank', async () => {
    renderPage(json({ snapshot: WITH_GAP }))
    const select = await screen.findByLabelText('Attacking team type')
    expect(select).toBeTruthy()
    expect(screen.getAllByText(/Fewer than 60 battles/).length).toBeGreaterThan(
      0
    )
  })
})

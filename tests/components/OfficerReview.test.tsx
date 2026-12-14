import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within
} from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import OfficerBriefing from '@/app/components/briefing/officer/OfficerBriefing'
import { officerExample } from '../../.storybook/fixtures/officer-review'

vi.mock('@/app/lib/db/client', () => ({
  dbClient: () => ({
    from: () => ({ select: () => ({ not: async () => ({ data: [] }) }) })
  })
}))
vi.mock('@/app/components/ui/BossPortrait', () => ({
  BossPortrait: () => null
}))

function briefing(story = '') {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, retryDelay: 0 } }
  })
  const request = vi.fn(async (input: string, init?: RequestInit) =>
    officerExample(
      new URL(input, 'http://localhost'),
      init?.method ?? 'GET',
      story
    )
  )
  vi.stubGlobal('fetch', request)
  render(
    <QueryClientProvider client={client}>
      <OfficerBriefing season="112" guildCode="EXAMPLE" />
    </QueryClientProvider>
  )
  return request
}

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('Officer review', () => {
  it('keeps one set of counts, loading only the member selected and returning to the same row', async () => {
    const requests = briefing()
    const filters = within(
      await screen.findByRole('group', { name: 'Filter members' })
    )
    expect(filters.getAllByRole('button')).toHaveLength(4)
    expect(screen.getByText('Lap 5 · Mortarion')).toBeVisible()
    expect(screen.queryByText(/Lap 5 \+ 40%/)).toBeNull()
    expect(
      filters.getByRole('button', { name: 'Needs support 3' })
    ).toHaveAttribute('aria-pressed', 'true')
    expect(
      screen.getByRole('link', { name: 'Open raid plan' })
    ).toHaveAttribute('href', '/boss-assignments?season=112')
    expect(
      requests.mock.calls.some(([url]) => url.includes('member-detail'))
    ).toBe(false)
    fireEvent.click(filters.getByRole('button', { name: 'Team upgrades 1' }))
    expect(screen.getByText(/46K.*estimated/i)).toBeVisible()
    const row = screen.getByRole('button', { name: /Example Cedar/ })
    fireEvent.click(row)
    const detail = await screen.findByRole('region', {
      name: 'Member detail for Example Cedar'
    })
    const back = screen.getByRole('button', { name: 'Back to members' })
    expect(back).toHaveFocus()
    expect(
      within(detail).getByRole('link', { name: /Open roster/ })
    ).toHaveAttribute(
      'href',
      '/player-stats?player=Example%20Cedar&guild=EXAMPLE&season=112'
    )
    fireEvent.keyDown(back, { key: 'Escape' })
    await waitFor(() => expect(row).toHaveFocus())
    expect(detail).not.toBeInTheDocument()
    expect(
      filters.getByRole('button', { name: 'Team upgrades 1' })
    ).toHaveAttribute('aria-pressed', 'true')
    expect(
      requests.mock.calls.every(
        ([, init]) => !init?.method || init.method === 'GET'
      )
    ).toBe(true)
  })
  it('switches between disjoint queues and exposes only appropriate actions', async () => {
    briefing()
    fireEvent.click(
      await screen.findByRole('button', { name: /Example Atlas/ })
    )
    expect(
      await screen.findByRole('button', { name: 'Assign coaching task' })
    ).toBeVisible()
    fireEvent.click(screen.getByRole('button', { name: 'Doing great 1' }))
    expect(
      screen.queryByRole('button', { name: 'Assign coaching task' })
    ).toBeNull()
    expect(screen.getByText(/4 strong attacks/)).toBeVisible()
    const rows = screen.getAllByRole('button', { name: /Example Juniper/ })
    expect(rows).toHaveLength(1)
    fireEvent.click(rows[0]!)
    await screen.findByRole('region', {
      name: 'Member detail for Example Juniper'
    })
    expect(screen.queryByRole('button', { name: 'Mark reviewed' })).toBeNull()
  })
  it('keeps an edited note available for manual copy when clipboard access fails', async () => {
    const writeText = vi.fn().mockRejectedValue(new Error('Unavailable'))
    const old = Object.getOwnPropertyDescriptor(navigator, 'clipboard')
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText }
    })
    try {
      const requests = briefing()
      fireEvent.click(
        await screen.findByRole('button', { name: /Example Atlas/ })
      )
      const open = await screen.findByRole('button', {
        name: 'Copy coaching note'
      })
      open.focus()
      fireEvent.click(open)
      const dialog = within(
        screen.getByRole('dialog', { name: 'Coaching note for Example Atlas' })
      )
      await waitFor(() =>
        expect(
          dialog.getByRole('button', { name: 'Close dialog' })
        ).toHaveFocus()
      )
      const editor = dialog.getByRole('textbox', { name: 'Coaching note' })
      fireEvent.change(editor, { target: { value: 'Try again together.' } })
      expect(writeText).not.toHaveBeenCalled()
      fireEvent.click(dialog.getByRole('button', { name: 'Copy to clipboard' }))
      expect(await dialog.findByRole('alert')).toHaveTextContent(
        /copy manually/i
      )
      expect(editor).toHaveFocus()
      expect(editor).toHaveValue('Try again together.')
      fireEvent.keyDown(editor, { key: 'Escape' })
      await waitFor(() => expect(open).toHaveFocus())
      expect(screen.queryByRole('dialog')).toBeNull()
      expect(
        requests.mock.calls.every(
          ([, init]) => !init?.method || init.method === 'GET'
        )
      ).toBe(true)
    } finally {
      if (old) Object.defineProperty(navigator, 'clipboard', old)
      else Reflect.deleteProperty(navigator, 'clipboard')
    }
  })
  it('allows a failed member read to be retried without losing the queue', async () => {
    const request = briefing('--officer-unavailable')
    fireEvent.click(
      await screen.findByRole('button', { name: /Example Atlas/ })
    )
    const retry = await screen.findByRole('button', {
      name: 'Retry member details'
    })
    request.mockImplementationOnce(async (url) =>
      officerExample(new URL(url, 'http://localhost'), 'GET', '')
    )
    fireEvent.click(retry)
    await screen.findByRole('region', {
      name: 'Member detail for Example Atlas'
    })
    expect(
      request.mock.calls.filter(([url]) => url.includes('member-detail'))
    ).toHaveLength(2)
  })
  it('does not retry an access denial or render restricted controls', async () => {
    const requests = briefing('--officer-forbidden')
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Officer access required'
    )
    expect(screen.queryByRole('button')).toBeNull()
    expect(requests).toHaveBeenCalledTimes(1)
  })

  it('shows the damage behind the chart, and labels the expectation separately', async () => {
    briefing()
    fireEvent.click(
      await screen.findByRole('button', { name: /Example Atlas/ })
    )
    const detail = within(
      await screen.findByRole('region', {
        name: 'Member detail for Example Atlas'
      })
    )
    expect(detail.getByText(/Expected 325K/i)).toBeVisible()
    fireEvent.click(detail.getByText('Attack history (4)'))
    const history = within(detail.getByRole('list', { name: 'Attack history' }))
    expect(history.getAllByRole('listitem')).toHaveLength(4)
    expect(history.getByText('248,500')).toBeVisible()
  })
  it('announces an unsuccessful follow-up change without removing the task or retrying the write', async () => {
    const requests = briefing()
    const action = await screen.findByRole('button', {
      name: 'Mark acknowledged'
    })
    fireEvent.click(action)
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Could not update the follow-up'
    )
    expect(action).toBeEnabled()
    expect(
      requests.mock.calls.filter(([, init]) => init?.method === 'PATCH')
    ).toHaveLength(1)
  })

  it('only acknowledges an open coaching task after the explicit review action', async () => {
    const requests = briefing()
    fireEvent.click(
      await screen.findByRole('button', { name: /Example Atlas/ })
    )
    const review = await screen.findByRole('button', { name: 'Mark reviewed' })
    await screen.findByRole('button', { name: 'Mark acknowledged' })
    expect(
      requests.mock.calls.filter(
        ([, init]) => init?.method === 'PATCH' || init?.method === 'POST'
      )
    ).toHaveLength(0)
    requests
      .mockImplementationOnce(async () =>
        Response.json({
          id: 'example-review',
          status: 'open',
          alreadyOpen: true
        })
      )
      .mockImplementationOnce(async () =>
        Response.json({ status: 'acknowledged' })
      )
    fireEvent.click(review)
    expect(
      screen.getByRole('button', { name: 'Assign coaching task' })
    ).toBeDisabled()
    expect(
      await screen.findByRole('button', { name: 'Reviewed' })
    ).toBeDisabled()
    expect(
      requests.mock.calls
        .filter(
          ([, init]) => init?.method === 'POST' || init?.method === 'PATCH'
        )
        .map(([path, init]) => [
          path,
          init?.method,
          JSON.parse(String(init?.body))
        ])
    ).toEqual([
      [
        '/api/officer/coaching-tasks',
        'POST',
        {
          displayName: 'Example Atlas',
          bossType: 'example-raid',
          encounterIndex: 0,
          raritySet: 'Legendary',
          season: '112'
        }
      ],
      [
        '/api/officer/coaching-tasks/example-review',
        'PATCH',
        { status: 'acknowledged' }
      ]
    ])
  })
})

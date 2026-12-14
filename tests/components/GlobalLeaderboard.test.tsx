import { beforeEach, describe, expect, it, vi } from 'vitest'
import userEvent from '@testing-library/user-event'
import { render, screen, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { GlobalLeaderboard } from '@/app/components/homepage/GlobalLeaderboard'

const { rpcSpy, fromSpy } = vi.hoisted(() => ({
  rpcSpy: vi.fn(),
  fromSpy: vi.fn()
}))

vi.mock('@/app/lib/db/client', () => ({
  assertClientSession: vi.fn(),
  dbClient: () => ({ rpc: rpcSpy, from: fromSpy })
}))

function renderLeaderboard() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } }
  })
  return render(
    <QueryClientProvider client={client}>
      <GlobalLeaderboard />
    </QueryClientProvider>
  )
}

describe('GlobalLeaderboard (anon boundary)', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    rpcSpy.mockResolvedValue({
      data: [
        {
          rank: 1,
          display_name: 'TestPlayerA',
          guild_display_name: '[Demo] Alpha Guild',
          cluster_display_name: 'Example Alliance',
          battle_count: 42,
          total_damage: 41750000,
          avg_damage: 994048,
          max_damage: 2500000,
          performance_score: 98.4,
          is_obfuscated: true
        },
        {
          rank: 2,
          display_name: 'TestPlayerB',
          guild_display_name: '[TG] Test Guild',
          cluster_display_name: 'Test Cluster',
          battle_count: 40,
          total_damage: 36512345,
          avg_damage: 912809,
          max_damage: 2400000,
          performance_score: 97.1,
          is_obfuscated: false
        }
      ],
      error: null
    })
  })

  it('reads through the privacy-aware RPC, never the raw view', async () => {
    renderLeaderboard()

    await waitFor(() => expect(rpcSpy).toHaveBeenCalled())

    expect(rpcSpy).toHaveBeenCalledWith('get_public_global_leaderboard', {
      p_limit: 10
    })
    // global_leaderboard bypasses the privacy mode and carries the raw guild UUID.
    expect(fromSpy).not.toHaveBeenCalled()
  })

  it('marks obfuscated damage so it is not presented as exact', async () => {
    renderLeaderboard()

    const marked = await screen.findAllByText('~41.75M')
    expect(marked.length).toBeGreaterThan(0)

    const exact = await screen.findAllByText('36.51M')
    expect(exact.length).toBeGreaterThan(0)
    exact.forEach((node) => expect(node.textContent).not.toContain('~'))
  })

  it('changes the ranking metric on the returned players without repeating the request', async () => {
    const keyboard = userEvent.setup()
    renderLeaderboard()
    await screen.findAllByText('TestPlayerA')
    await keyboard.click(screen.getByRole('radio', { name: 'Score' }))
    expect(screen.getByRole('radio', { name: 'Score' })).toBeChecked()
    expect(screen.getByText(/60% total/)).toBeVisible()
    expect(rpcSpy).toHaveBeenCalledTimes(1)
  })

  it('offers retry after a failed read and distinguishes an empty response', async () => {
    rpcSpy
      .mockResolvedValueOnce({ data: null, error: { message: 'Unavailable' } })
      .mockResolvedValueOnce({ data: [], error: null })
    const keyboard = userEvent.setup()
    renderLeaderboard()
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Rankings unavailable'
    )
    await keyboard.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByText('No published results yet')).toBeVisible()
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('renders no guild UUID anywhere in the output', async () => {
    const { container } = renderLeaderboard()

    await waitFor(() => expect(rpcSpy).toHaveBeenCalled())

    const uuid = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i
    expect(uuid.test(container.innerHTML)).toBe(false)
  })
})

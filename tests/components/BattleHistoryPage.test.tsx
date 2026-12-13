import { act, renderHook, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { useBattleLogData } from '@/app/lib/hooks/useBattleLogData'

const { from, rpc } = vi.hoisted(() => ({ from: vi.fn(), rpc: vi.fn() }))
vi.mock('@/app/lib/db/client', () => ({
  assertClientSession: vi.fn(),
  dbClient: () => ({ from, rpc })
}))
vi.mock('@/app/lib/catalogs', () => ({ loadHeroCatalog: vi.fn() }))

const example = {
  id: 3,
  displayName: 'Example North',
  Name: 'Example Regent',
  damageDealt: 10200,
  encounterId: 0,
  loopIndex: 2
}
const page = { data: [example], count: 1, error: null }
function setup() {
  const range = vi.fn().mockResolvedValue(page)
  const builder = {
    select: vi.fn().mockReturnThis(),
    eq: vi.fn().mockReturnThis(),
    order: vi.fn().mockReturnThis(),
    range
  }
  const teams = {
    select: vi.fn().mockReturnThis(),
    order: vi.fn().mockResolvedValue({ data: [], error: null })
  }
  from.mockImplementation((table) => (table === 'meta_teams' ? teams : builder))
  return builder
}
const history = (guild: string) =>
  useBattleLogData({
    guild,
    season: '112',
    page: 0,
    pageSize: 25,
    buildFilters: (query) => query.eq('Guild', guild)
  })

describe('battle log snapshots', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    rpc.mockResolvedValue({ data: [], error: null })
  })
  it('gets the exact count with the page and resolves equal times consistently', async () => {
    const q = setup()
    const { result } = renderHook(() => history('EXAMPLE'))
    await waitFor(() => expect(result.current.loading).toBe(false))
    expect(q.select).toHaveBeenCalledTimes(1)
    expect(q.select).toHaveBeenCalledWith(
      expect.stringContaining('loopIndex'),
      { count: 'exact' }
    )
    expect(q.eq.mock.calls).toEqual([['Guild', 'EXAMPLE']])
    expect(q.order).toHaveBeenLastCalledWith('id', { ascending: false })
    expect(q.range).toHaveBeenCalledWith(0, 24)
    expect(result.current).toMatchObject({
      entries: [example],
      totalCount: 1,
      failed: false
    })
  })
  it('offers a retry for a missing count or a short page, even when the query returns records', async () => {
    const q = setup()
    q.range
      .mockResolvedValueOnce({ ...page, count: null })
      .mockResolvedValueOnce({ ...page, count: 2 })
    const { result } = renderHook(() => history('EXAMPLE'))
    await waitFor(() => expect(result.current.failed).toBe(true))
    expect(result.current.entries).toHaveLength(0)
    act(() => result.current.retry())
    await waitFor(() => expect(q.range).toHaveBeenCalledTimes(2))
    await waitFor(() => expect(result.current.failed).toBe(true))
    act(() => result.current.retry())
    await waitFor(() => expect(result.current.totalCount).toBe(1))
    expect(result.current.failed).toBe(false)
  })
  it('shows current results without comparisons if the optional comparison request fails', async () => {
    const q = setup()
    rpc
      .mockResolvedValueOnce({
        data: [
          {
            display_name: 'Example North',
            boss_name: 'Example Regent',
            player_vs_guild_avg: 17
          }
        ],
        error: null
      })
      .mockRejectedValueOnce(new Error('Offline'))
    const { result, rerender } = renderHook(history, {
      initialProps: 'EXAMPLE'
    })
    await waitFor(() =>
      expect(result.current.guildPerformancePctMap.size).toBe(1)
    )
    rerender('OTHER')
    await waitFor(() => expect(result.current.loading).toBe(false))
    expect(result.current).toMatchObject({
      entries: [example],
      totalCount: 1,
      partial: true,
      failed: false
    })
    expect(result.current.guildPerformancePctMap.size).toBe(0)
    act(() => result.current.retry())
    await waitFor(() => expect(result.current.partial).toBe(false))
    expect(q.range).toHaveBeenCalledTimes(2)
  })
  it('ignores a late result from a previously selected guild', async () => {
    const q = setup()
    let respond!: (value: typeof page) => void
    q.range.mockReturnValueOnce(
      new Promise<typeof page>((resolve) => {
        respond = resolve
      })
    )
    const { result, rerender } = renderHook(history, {
      initialProps: 'EXAMPLE'
    })
    await waitFor(() => expect(q.range).toHaveBeenCalledTimes(1))
    rerender('OTHER')
    await waitFor(() => expect(result.current.totalCount).toBe(1))
    await act(async () => {
      respond({ ...page, data: [{ ...example, id: 4 }] })
    })
    expect(result.current.entries[0]?.id).toBe(3)
  })
})

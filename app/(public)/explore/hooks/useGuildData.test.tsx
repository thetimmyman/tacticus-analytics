import { act, renderHook, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useGuildData } from './useGuildData'

const { fromMock, rpcMock, channelMock } = vi.hoisted(() => ({
  fromMock: vi.fn(),
  rpcMock: vi.fn(),
  channelMock: vi.fn()
}))

vi.mock('@/app/lib/db/client', () => ({
  dbClient: () => ({
    from: fromMock,
    rpc: rpcMock,
    channel: channelMock
  })
}))

vi.mock('@/app/lib/logging/client', () => ({
  createComponentLogger: () => ({
    debug: vi.fn(),
    error: vi.fn()
  })
}))

interface SnapshotRow {
  guild_code: string
  guild_tag?: string
  guild_name: string
  cluster_code: string
  cluster_name: string
  season: string
  rank: number
  war_rank: number | null
  total_battles: number
  active_players: number
  total_damage: number
  avg_damage_per_battle: number
  top_boss_hits: []
  votlw_champions: []
  veteran_count: number
  last_updated: string
  explore_privacy_mode: string
}

type QueryResult<T> = { data: T | null; error: unknown }

interface Deferred<T> {
  promise: Promise<T>
  resolve: (value: T) => void
  reject: (reason?: unknown) => void
}

function createDeferred<T>(): Deferred<T> {
  let resolve!: (value: T) => void
  let reject!: (reason?: unknown) => void
  const promise = new Promise<T>((res, rej) => {
    resolve = res
    reject = rej
  })
  return { promise, resolve, reject }
}

function makeSnapshot(
  n: number,
  overrides: Partial<SnapshotRow> = {}
): SnapshotRow {
  return {
    guild_code: `G${String(n).padStart(4, '0')}`,
    guild_name: `Synthetic Guild ${n}`,
    cluster_code: 'C1',
    cluster_name: 'Cluster One',
    season: '114',
    rank: n,
    war_rank: null,
    total_battles: 25,
    active_players: 20,
    total_damage: 1_000_000 * n,
    avg_damage_per_battle: 40_000 * n,
    top_boss_hits: [],
    votlw_champions: [],
    veteran_count: 5,
    last_updated: '2026-12-13T12:00:00.000Z',
    explore_privacy_mode: 'public',
    ...overrides
  }
}

async function flushMicrotasks() {
  await act(async () => {
    await Promise.resolve()
    await Promise.resolve()
    await Promise.resolve()
  })
}

function setVisibilityState(state: DocumentVisibilityState) {
  Object.defineProperty(document, 'visibilityState', {
    configurable: true,
    value: state
  })
}

const selected = vi.fn()
function snapshotRows(response: Promise<QueryResult<SnapshotRow[]>>) {
  const query = {
    select: (...args: unknown[]) => {
      selected(...args)
      return query
    },
    order: () => query,
    range: async () => {
      const result = await response
      return { ...result, count: result.data?.length ?? null }
    }
  }
  return query
}
describe('useGuildData snapshot refresh boundary', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    setVisibilityState('visible')
    fromMock.mockImplementation((table: string) => {
      if (table === 'public_guild_snapshots_explore') {
        return snapshotRows(Promise.resolve({ data: [], error: null }))
      }

      throw new Error(`Unexpected table query: ${table}`)
    })
  })

  afterEach(() => {
    vi.useRealTimers()
    setVisibilityState('visible')
  })

  it('does not invoke the refresh RPC when the initial snapshot query is empty', async () => {
    const { result } = renderHook(() => useGuildData())

    await waitFor(() => expect(result.current.loading).toBe(false))

    expect(fromMock).toHaveBeenCalledWith('public_guild_snapshots_explore')
    expect(rpcMock).not.toHaveBeenCalled()
  })

  it('reads only public summary fields and follows short pages without dropping eligible guilds', async () => {
    const pages = [makeSnapshot(1, { guild_tag: 'PUBLIC' }), makeSnapshot(2)]
    const ranges = vi.fn()
    fromMock.mockImplementation((table: string) => {
      expect(table).toBe('public_guild_snapshots_explore')
      const query = {
        select: (...args: unknown[]) => {
          selected(...args)
          return query
        },
        order: () => query,
        range: async (from: number) => {
          ranges(from)
          return { data: pages.slice(from, from + 1), count: 2, error: null }
        }
      }
      return query
    })
    const { result } = renderHook(() => useGuildData())
    await waitFor(() => expect(result.current.loading).toBe(false))
    expect(ranges.mock.calls).toEqual([[0], [1]])
    expect(result.current.guilds).toHaveLength(2)
    expect(result.current.guilds[0]?.guild_tag).toBe('PUBLIC')
    const select = String(selected.mock.calls[0]?.[0]).split(',')
    expect(select).toContain('guild_tag')
    expect(select).not.toContain('top_boss_hits')
    expect(select).not.toContain('votlw_champions')
    expect(select).not.toContain('*')
    expect(fromMock).not.toHaveBeenCalledWith('guild_config')
  })
  it('manually refreshes by re-fetching snapshots without invoking the refresh RPC', async () => {
    const { result } = renderHook(() => useGuildData())

    await waitFor(() => expect(result.current.loading).toBe(false))
    expect(
      fromMock.mock.calls.filter(
        ([table]) => table === 'public_guild_snapshots_explore'
      )
    ).toHaveLength(1)

    await act(async () => {
      await result.current.handleManualRefresh()
    })

    expect(
      fromMock.mock.calls.filter(
        ([table]) => table === 'public_guild_snapshots_explore'
      )
    ).toHaveLength(2)
    expect(rpcMock).not.toHaveBeenCalled()
  })

  it('does not open a Realtime channel for cron-owned snapshots', async () => {
    const { result } = renderHook(() => useGuildData())

    await waitFor(() => expect(result.current.loading).toBe(false))

    expect(channelMock).not.toHaveBeenCalled()
  })

  it('prevents an older delayed manual success or failure from overwriting a newer timed poll', async () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-12-13T12:00:00.000Z'))

    const snapshotDeferreds: Deferred<QueryResult<SnapshotRow[]>>[] = []
    fromMock.mockImplementation((table: string) => {
      if (table === 'public_guild_snapshots_explore') {
        const d = createDeferred<QueryResult<SnapshotRow[]>>()
        snapshotDeferreds.push(d)
        return snapshotRows(d.promise)
      }
      throw new Error(`Unexpected table query: ${table}`)
    })

    const { result } = renderHook(() => useGuildData())

    // Initial load returns 3 guilds at 12:00:00
    snapshotDeferreds[0]!.resolve({
      data: [makeSnapshot(1), makeSnapshot(2), makeSnapshot(3)],
      error: null
    })
    await flushMicrotasks()
    expect(result.current.guilds).toHaveLength(3)
    expect(result.current.loading).toBe(false)

    // Advance 4m50s and start a slow manual refresh (Request 1)
    await act(async () => {
      vi.advanceTimersByTime(4 * 60 * 1000 + 50_000)
    })
    let manualPromise!: Promise<void>
    act(() => {
      manualPromise = result.current.handleManualRefresh()
    })
    expect(snapshotDeferreds).toHaveLength(2)
    expect(result.current.refreshing).toBe(true)

    // 10s later, the 5-minute scheduled poll fires (Request 2)
    await act(async () => {
      vi.advanceTimersByTime(10_000)
    })
    expect(snapshotDeferreds).toHaveLength(3)

    // Newer timed Request 2 completes FIRST with 5 guilds at 12:05:00
    snapshotDeferreds[2]!.resolve({
      data: [
        makeSnapshot(1),
        makeSnapshot(2),
        makeSnapshot(3),
        makeSnapshot(4),
        makeSnapshot(5)
      ],
      error: null
    })
    await flushMicrotasks()

    expect(result.current.guilds).toHaveLength(5)
    expect(result.current.lastRefreshed?.toISOString()).toBe(
      '2026-12-13T12:05:00.000Z'
    )
    expect(result.current.error).toBeNull()
    expect(result.current.loading).toBe(false)
    expect(result.current.refreshing).toBe(false)

    // Advance clock and resolve older manual Request 1 LATE with only 1 stale guild
    await act(async () => {
      vi.advanceTimersByTime(5_000)
    })
    snapshotDeferreds[1]!.resolve({ data: [makeSnapshot(99)], error: null })
    await act(async () => {
      await manualPromise
    })
    await flushMicrotasks()

    // Newer 5-guild snapshot & timestamp must remain intact
    expect(result.current.guilds).toHaveLength(5)
    expect(result.current.lastRefreshed?.toISOString()).toBe(
      '2026-12-13T12:05:00.000Z'
    )
    expect(result.current.error).toBeNull()

    // Repeat with older manual failing AFTER a newer timed poll succeeds
    await act(async () => {
      vi.advanceTimersByTime(4 * 60 * 1000 + 45_000)
    })
    act(() => {
      manualPromise = result.current.handleManualRefresh()
    })
    await act(async () => {
      vi.advanceTimersByTime(10_000)
    })
    expect(snapshotDeferreds).toHaveLength(5)

    // Newer timed Request 4 succeeds with 5 guilds at 12:10:00
    snapshotDeferreds[4]!.resolve({
      data: [
        makeSnapshot(1),
        makeSnapshot(2),
        makeSnapshot(3),
        makeSnapshot(4),
        makeSnapshot(5)
      ],
      error: null
    })
    await flushMicrotasks()

    // Older manual Request 3 fails late
    snapshotDeferreds[3]!.resolve({
      data: null,
      error: { message: 'timeout' }
    })
    await act(async () => {
      await manualPromise
    })
    await flushMicrotasks()

    expect(result.current.guilds).toHaveLength(5)
    expect(result.current.error).toBeNull()
    expect(result.current.lastRefreshed?.toISOString()).toBe(
      '2026-12-13T12:10:00.000Z'
    )
  })

  it('ignores an older read finishing first while a newer overlapping read is still in flight', async () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-12-13T12:00:00.000Z'))

    const snapshotDeferreds: Deferred<QueryResult<SnapshotRow[]>>[] = []
    fromMock.mockImplementation((table: string) => {
      if (table === 'public_guild_snapshots_explore') {
        const d = createDeferred<QueryResult<SnapshotRow[]>>()
        snapshotDeferreds.push(d)
        return snapshotRows(d.promise)
      }
      throw new Error(`Unexpected table query: ${table}`)
    })

    const { result } = renderHook(() => useGuildData())

    // Initial load returns 3 guilds
    snapshotDeferreds[0]!.resolve({
      data: [makeSnapshot(1), makeSnapshot(2), makeSnapshot(3)],
      error: null
    })
    await flushMicrotasks()

    // Start timed poll (Request 1) at 5m, then trigger manual refresh (Request 2) while Request 1 is still open
    await act(async () => {
      vi.advanceTimersByTime(5 * 60 * 1000)
    })
    expect(snapshotDeferreds).toHaveLength(2)

    let manualPromise!: Promise<void>
    act(() => {
      manualPromise = result.current.handleManualRefresh()
    })
    expect(snapshotDeferreds).toHaveLength(3)
    expect(result.current.loading).toBe(true)
    expect(result.current.refreshing).toBe(true)

    // Older timed Request 1 fails FIRST while newer manual Request 2 is still in flight
    snapshotDeferreds[1]!.reject(new Error('stale failure'))
    await flushMicrotasks()

    // Older failure must NOT set error, wipe guilds, or clear loading/refreshing while Request 2 runs
    expect(result.current.error).toBeNull()
    expect(result.current.guilds).toHaveLength(3)
    expect(result.current.loading).toBe(true)
    expect(result.current.refreshing).toBe(true)

    // Newer manual Request 2 succeeds with 4 guilds
    await act(async () => {
      vi.advanceTimersByTime(2_000)
    })
    snapshotDeferreds[2]!.resolve({
      data: [
        makeSnapshot(1),
        makeSnapshot(2),
        makeSnapshot(3),
        makeSnapshot(4)
      ],
      error: null
    })
    await act(async () => {
      await manualPromise
    })
    await flushMicrotasks()

    expect(result.current.guilds).toHaveLength(4)
    expect(result.current.error).toBeNull()
    expect(result.current.loading).toBe(false)
    expect(result.current.refreshing).toBe(false)
    expect(result.current.lastRefreshed?.toISOString()).toBe(
      '2026-12-13T12:05:02.000Z'
    )
  })

  it('surfaces initial and reload read failures without clearing prior guilds and recovers on read-only retry', async () => {
    let call = 0
    fromMock.mockImplementation((table: string) => {
      if (table === 'public_guild_snapshots_explore') {
        call += 1
        let response: Promise<QueryResult<SnapshotRow[]>>
        if (call === 1) {
          response = Promise.resolve({
            data: null,
            error: { message: 'database temporarily unavailable' }
          })
        } else if (call === 2) {
          response = Promise.resolve({
            data: [makeSnapshot(1), makeSnapshot(2)],
            error: null
          })
        } else if (call === 3) {
          response = Promise.reject(new Error('network reset'))
        } else {
          response = Promise.resolve({
            data: [makeSnapshot(1), makeSnapshot(2), makeSnapshot(3)],
            error: null
          })
        }
        return snapshotRows(response)
      }
      throw new Error(`Unexpected table query: ${table}`)
    })

    const { result } = renderHook(() => useGuildData())

    // 1. Initial load fails
    await waitFor(() => expect(result.current.loading).toBe(false))
    expect(result.current.guilds).toEqual([])
    expect(result.current.lastRefreshed).toBeNull()
    expect(result.current.error).toBeTruthy()

    // 2. Retry succeeds with 2 guilds
    await act(async () => {
      await result.current.handleManualRefresh()
    })
    expect(result.current.error).toBeNull()
    expect(result.current.guilds).toHaveLength(2)
    const firstSuccessTime = result.current.lastRefreshed
    expect(firstSuccessTime).not.toBeNull()

    // 3. Reload fails — preserves prior 2 guilds and lastRefreshed timestamp while exposing error
    await act(async () => {
      await result.current.handleManualRefresh()
    })
    expect(result.current.error).toBeTruthy()
    expect(result.current.guilds).toHaveLength(2)
    expect(result.current.lastRefreshed).toBe(firstSuccessTime)

    // 4. Subsequent retry recovers cleanly without invoking any write RPC or Realtime channel
    await act(async () => {
      await result.current.handleManualRefresh()
    })
    expect(result.current.error).toBeNull()
    expect(result.current.guilds).toHaveLength(3)
    expect(rpcMock).not.toHaveBeenCalled()
    expect(channelMock).not.toHaveBeenCalled()
  })

  it('removes guilds that become ineligible and clears cleanly on a valid empty snapshot', async () => {
    let call = 0
    fromMock.mockImplementation((table: string) => {
      if (table === 'public_guild_snapshots_explore') {
        call += 1
        const data =
          call === 1
            ? [makeSnapshot(1), makeSnapshot(2)]
            : call === 2
              ? [
                  makeSnapshot(1),
                  makeSnapshot(2, { explore_privacy_mode: 'hide_all' })
                ]
              : []
        return snapshotRows(Promise.resolve({ data, error: null }))
      }
      throw new Error(`Unexpected table query: ${table}`)
    })

    const { result } = renderHook(() => useGuildData())

    await waitFor(() => expect(result.current.loading).toBe(false))
    expect(result.current.guilds.map((g) => g.guild_code)).toEqual([
      'G0001',
      'G0002'
    ])

    // Guild 2 switches to hide_all -> removed cleanly on refresh
    await act(async () => {
      await result.current.handleManualRefresh()
    })
    expect(result.current.error).toBeNull()
    expect(result.current.guilds.map((g) => g.guild_code)).toEqual(['G0001'])

    // Valid empty source -> guilds becomes [] with error still null
    await act(async () => {
      await result.current.handleManualRefresh()
    })
    expect(result.current.error).toBeNull()
    expect(result.current.guilds).toEqual([])
    expect(result.current.lastRefreshed).not.toBeNull()
  })

  it('skips scheduled polling while hidden and refreshes upon returning visible after a missed poll', async () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-12-13T12:00:00.000Z'))

    let snapshotCalls = 0
    fromMock.mockImplementation((table: string) => {
      if (table === 'public_guild_snapshots_explore') {
        snapshotCalls += 1
        return snapshotRows(
          Promise.resolve({ data: [makeSnapshot(snapshotCalls)], error: null })
        )
      }
      throw new Error(`Unexpected table query: ${table}`)
    })

    renderHook(() => useGuildData())
    await flushMicrotasks()
    expect(snapshotCalls).toBe(1)

    // Brief hide/show (< 5 min, no missed poll) does NOT trigger a redundant fetch
    setVisibilityState('hidden')
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'))
    })
    await act(async () => {
      vi.advanceTimersByTime(30_000)
    })
    setVisibilityState('visible')
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'))
    })
    await flushMicrotasks()
    expect(snapshotCalls).toBe(1)

    // Hide across a 5-minute tick -> poll is skipped while hidden
    setVisibilityState('hidden')
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'))
    })
    await act(async () => {
      vi.advanceTimersByTime(5 * 60 * 1000)
    })
    await flushMicrotasks()
    expect(snapshotCalls).toBe(1)

    // Returning visible immediately catches up with a read-only refresh
    setVisibilityState('visible')
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'))
    })
    await flushMicrotasks()
    expect(snapshotCalls).toBe(2)
    expect(rpcMock).not.toHaveBeenCalled()
  })
})

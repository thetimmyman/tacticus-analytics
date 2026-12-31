import { act, cleanup, renderHook, waitFor } from '@testing-library/react'
import { afterEach, it, expect, vi } from 'vitest'
import {
  useFetchPlayerStats,
  type UseFetchPlayerStatsOptions
} from '@/app/components/playerstats/hooks/useFetchPlayerStats'
import { createInitialState } from '@/app/components/playerstats/state'

const tokens = vi.hoisted(() => vi.fn(async () => null))
vi.mock('@/app/components/playerstats/hooks/data-fetchers', () => ({
  fetchTokenAvailability: tokens
}))
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  tokens.mockClear()
})

type ReportClient = NonNullable<
  UseFetchPlayerStatsOptions['supabaseRef']['current']
>

function report(player = 'Example Atlas'): UseFetchPlayerStatsOptions {
  const state = createInitialState({ player, guild: 'EXAMPLE', season: '112' })
  state.context = {
    resolvedGuild: 'EXAMPLE',
    resolvedGuildName: 'Example Alliance',
    resolvedClusterCode: null,
    mapping: null,
    assignments: null,
    status: 'success'
  }
  state.stats = { playerKey: player } as NonNullable<typeof state.stats>
  return {
    state,
    stateRef: { current: state },
    dispatch: vi.fn(),
    // This player has no mapping, so no assignment or ranking reads should run.
    supabaseRef: { current: {} as ReportClient },
    selectedGuild: 'EXAMPLE',
    selectedSeason: '112',
    selectedPlayerName: player,
    clusterCode: '',
    userRole: 'officer',
    playerStatsKey: player,
    weightedAveragesRef: { current: {} },
    bossRankingsFetchedRef: { current: '' }
  }
}
const empty = () =>
  Response.json({
    performance: {},
    tokens: {},
    reliability: {},
    totalDamage: {}
  })
it('retries unavailable history without starting a second token fetch', async () => {
  const request = vi
    .fn()
    .mockResolvedValueOnce(new Response(null, { status: 503 }))
    .mockResolvedValueOnce(empty())
  vi.stubGlobal('fetch', request)
  const args = report()
  const { result } = renderHook(() => useFetchPlayerStats(args))
  await waitFor(() => expect(result.current.historyStatus).toBe('error'))
  act(() => result.current.retryHistory())
  await waitFor(() => expect(result.current.historyStatus).toBe('success'))
  expect(request).toHaveBeenCalledTimes(2)
  expect(tokens).toHaveBeenCalledTimes(1)
})
it('drops late history when an officer changes players before the request settles', async () => {
  let done!: (res: Response) => void
  const wait = new Promise<Response>((resolve) => {
    done = resolve
  })
  vi.stubGlobal(
    'fetch',
    vi.fn().mockReturnValueOnce(wait).mockResolvedValueOnce(empty())
  )
  const first = report()
  const { result, rerender } = renderHook(useFetchPlayerStats, {
    initialProps: first
  })
  expect(result.current.historyStatus).toBe('loading')
  rerender(report('Example Cedar'))
  await waitFor(() => expect(result.current.historyStatus).toBe('success'))
  await act(async () => {
    done(new Response(null, { status: 500 }))
    await wait
  })
  expect(first.dispatch).not.toHaveBeenCalled()
  expect(result.current.historyStatus).toBe('success')
})
it('takes placements from the history instead of asking again by login ID', async () => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(empty()))
  const rpc = vi.fn((_name: string) => ({
    single: async () => ({ data: null, error: null })
  }))
  const args = report()
  args.state.context!.mapping = {
    user_id: 'synthetic-login'
  } as NonNullable<typeof args.state.context>['mapping']
  args.supabaseRef = { current: { rpc } as unknown as ReportClient }
  const { result } = renderHook(() => useFetchPlayerStats(args))
  await waitFor(() => expect(result.current.historyStatus).toBe('success'))
  expect(rpc.mock.calls.map(([name]) => name)).toEqual([
    'calculate_player_reliability'
  ])
})

import { act, renderHook, waitFor } from '@testing-library/react'
import { beforeEach, expect, it, vi } from 'vitest'
import { usePlayerStatsController } from '@/app/components/playerstats/hooks/usePlayerStatsController'

const api = vi.hoisted(() => ({ players: vi.fn(), stats: vi.fn() }))
vi.mock('@/app/lib/db/client', () => ({ dbClient: () => ({}) }))
vi.mock('@/app/components/playerstats/hooks/data-fetchers', () => ({
  fetchAvailablePlayers: api.players
}))
vi.mock('@/app/(dashboard)/player-stats/search/[searchName]/actions', () => ({
  fetchPlayerStats: api.stats
}))
vi.mock('@/app/components/playerstats/hooks/useFetchPlayerStats', () => ({
  useFetchPlayerStats: () => {}
}))
vi.mock('@/app/components/playerstats/hooks/useBossRankings', () => ({
  useBossRankings: () => {}
}))

const search = {
  selectedGuild: 'red',
  selectedSeason: '42',
  userDisplayName: 'SampleViewer',
  userRole: 'leader',
  initialSearch: 'SampleGuest'
}

beforeEach(() => {
  api.players.mockReset()
  api.stats
    .mockReset()
    .mockImplementation(async (_name: string, guild: string) => ({
      stats: { bossStats: {}, primeStats: {} },
      context: { resolvedGuild: guild }
    }))
})

it('resolves the guild before fetching another player by name', async () => {
  let finish!: () => void
  api.players.mockReturnValue(
    new Promise((resolve) => {
      finish = () =>
        resolve({ players: ['SampleGuest'], guildMap: { SampleGuest: 'blue' } })
    })
  )
  const view = renderHook(() => usePlayerStatsController(search))
  await act(async () => {})
  expect(api.stats).not.toHaveBeenCalled()
  await act(async () => finish())
  expect(api.stats).toHaveBeenCalledExactlyOnceWith('SampleGuest', 'blue', '42')
  expect(view.result.current.state.context?.resolvedGuild).toBe('blue')
})

it('falls back to the selected guild when the directory is empty', async () => {
  api.players.mockResolvedValue({ players: [], guildMap: {} })
  renderHook(() => usePlayerStatsController(search))
  await waitFor(() =>
    expect(api.stats).toHaveBeenCalledWith('SampleGuest', 'red', '42')
  )
})

it('honors the guild specified by the link even if another guild has the same player name', async () => {
  api.players.mockResolvedValue({
    players: ['SampleGuest'],
    guildMap: { SampleGuest: 'blue' }
  })
  const link = { ...search, hasExplicitGuild: true }
  renderHook(() => usePlayerStatsController(link))
  await act(async () => {})
  expect(api.stats).toHaveBeenCalledExactlyOnceWith('SampleGuest', 'red', '42')
})

it('does not delay the viewer’s own report', async () => {
  api.players.mockReturnValue(new Promise(() => {}))
  renderHook(() =>
    usePlayerStatsController({
      ...search,
      initialSearch: search.userDisplayName
    })
  )
  await act(async () => {})
  expect(api.stats).toHaveBeenCalledExactlyOnceWith('SampleViewer', 'red', '42')
})

it('keeps a choice of guild separate from the player name sent to the report', async () => {
  api.players.mockResolvedValue({
    players: ['SampleGuest · South', 'SampleGuest · West', 'Solo'],
    guildMap: { Solo: 'red' },
    choices: {
      'SampleGuest · South': { player: 'SampleGuest', guild: 'red' },
      'SampleGuest · West': { player: 'SampleGuest', guild: 'blue' }
    }
  })
  const view = renderHook(() =>
    usePlayerStatsController({ ...search, hasExplicitGuild: true })
  )
  await act(async () => {})
  await act(async () => view.result.current.selectPlayer('SampleGuest · West'))
  expect(api.stats).toHaveBeenLastCalledWith('SampleGuest', 'blue', '42')
  expect(view.result.current.state.selection.player).toBe('SampleGuest')
  const before = view.result.current.state.stats
  expect(before).toBeTruthy()
  await act(async () => view.result.current.selectPlayer('SampleGuest · West'))
  expect(view.result.current.state.stats).toBe(before)
  await act(async () => view.result.current.selectPlayer('SampleGuest · South'))
  expect(api.stats).toHaveBeenLastCalledWith('SampleGuest', 'red', '42')
  await act(async () => view.result.current.selectPlayer('Solo'))
  expect(api.stats).toHaveBeenLastCalledWith('Solo', 'red', '42')
})

const pastSeason = {
  players: ['SampleGuest', 'Previous'],
  guildMap: { SampleGuest: 'blue', Previous: 'blue' },
  seasonNames: { SampleGuest: 'Previous' }
}

it('resolves the historical name on both search and selection, scoped to the selected season', async () => {
  api.players.mockImplementation(async ({ season }) =>
    season === '42'
      ? pastSeason
      : {
          players: ['SampleGuest'],
          guildMap: { SampleGuest: 'red' }
        }
  )
  const screen = renderHook(
    (selectedSeason) => usePlayerStatsController({ ...search, selectedSeason }),
    { initialProps: '42' }
  )
  await act(async () => {})
  expect(api.stats).toHaveBeenCalledExactlyOnceWith('Previous', 'blue', '42')
  expect(screen.result.current.state.selection.player).toBe('SampleGuest')
  expect(screen.result.current.seasonPlayerName).toBe('Previous')
  await act(async () => screen.result.current.selectPlayer('Previous'))
  expect(screen.result.current.state.stats).toBeTruthy()
  await act(async () => screen.result.current.selectPlayer('SampleGuest'))
  expect(api.stats).toHaveBeenLastCalledWith('Previous', 'blue', '42')
  await act(async () => screen.result.current.selectPlayer('SampleGuest'))
  expect(screen.result.current.state.stats).toBeTruthy()
  await act(async () => screen.rerender('43'))
  expect(api.stats).toHaveBeenLastCalledWith('SampleGuest', 'red', '43')
  expect(api.stats).not.toHaveBeenCalledWith('Previous', 'blue', '43')
  expect(screen.result.current.seasonPlayerName).toBeUndefined()
})

it('keeps the requested name and guild on an explicit roster link', async () => {
  api.players.mockResolvedValue(pastSeason)
  renderHook(() =>
    usePlayerStatsController({ ...search, hasExplicitGuild: true })
  )
  await act(async () => {})
  expect(api.stats).toHaveBeenCalledExactlyOnceWith('SampleGuest', 'red', '42')
})

it('discards a late report while the next season is still resolving a rename', async () => {
  let oldDone!: () => void
  let listDone!: () => void
  const late = new Promise((resolve) => {
    oldDone = () =>
      resolve({ stats: { totalDamage: 7 }, context: { resolvedGuild: 'blue' } })
  })
  const list = new Promise((resolve) => {
    listDone = () =>
      resolve({ players: ['SampleGuest'], guildMap: { SampleGuest: 'red' } })
  })
  api.players.mockImplementation(({ season }) =>
    season === '42' ? Promise.resolve(pastSeason) : list
  )
  api.stats.mockReturnValueOnce(late)
  const view = renderHook(
    (selectedSeason) => usePlayerStatsController({ ...search, selectedSeason }),
    { initialProps: '42' }
  )
  await act(async () => {})
  expect(api.stats).toHaveBeenCalledExactlyOnceWith('Previous', 'blue', '42')
  await act(async () => view.rerender('43'))
  await act(async () => oldDone())
  expect(view.result.current.state.stats).toBeNull()
  await act(async () => listDone())
  expect(api.stats).toHaveBeenLastCalledWith('SampleGuest', 'red', '43')
})

const disambiguated = {
  players: ['Aster · South', 'Aster · West'],
  guildMap: {},
  choices: {
    'Aster · South': { player: 'Aster', guild: 'red' },
    'Aster · West': { player: 'Aster', guild: 'blue' }
  }
}

it('preserves pickedGuild on a season-only change after context resolves', async () => {
  api.players.mockImplementation(async ({ season }) =>
    season === '84'
      ? disambiguated
      : {
          players: ['Aster'],
          guildMap: { Aster: 'red' }
        }
  )
  const view = renderHook(
    ({ selectedGuild, selectedSeason }) =>
      usePlayerStatsController({ ...search, selectedGuild, selectedSeason }),
    { initialProps: { selectedGuild: 'red', selectedSeason: '84' } }
  )
  await act(async () => {})
  await act(async () => view.result.current.selectPlayer('Aster · West'))
  expect(api.stats).toHaveBeenLastCalledWith('Aster', 'blue', '84')
  expect(view.result.current.state.context?.resolvedGuild).toBe('blue')
  expect(view.result.current.state.selection.guild).toBe('blue')
  expect(view.result.current.state.selection.pickedGuild).toBe('blue')

  await act(async () =>
    view.rerender({ selectedGuild: 'red', selectedSeason: '85' })
  )
  expect(view.result.current.state.selection.pickedGuild).toBe('blue')
  expect(view.result.current.state.selection.guild).toBe('blue')
  expect(api.stats).toHaveBeenLastCalledWith('Aster', 'blue', '85')
  expect(api.stats).not.toHaveBeenCalledWith('Aster', 'red', '85')
})

it('clears pickedGuild when the selectedGuild prop changes', async () => {
  api.players.mockResolvedValue(disambiguated)
  const view = renderHook(
    ({ selectedGuild, selectedSeason }) =>
      usePlayerStatsController({ ...search, selectedGuild, selectedSeason }),
    { initialProps: { selectedGuild: 'red', selectedSeason: '84' } }
  )
  await act(async () => {})
  await act(async () => view.result.current.selectPlayer('Aster · West'))
  expect(api.stats).toHaveBeenLastCalledWith('Aster', 'blue', '84')
  expect(view.result.current.state.selection.pickedGuild).toBe('blue')

  await act(async () =>
    view.rerender({ selectedGuild: 'green', selectedSeason: '84' })
  )
  expect(view.result.current.state.selection.pickedGuild).toBeUndefined()
  expect(view.result.current.state.selection.guild).toBe('green')
  expect(api.stats).toHaveBeenLastCalledWith('Aster', 'green', '84')
})

it('clears pickedGuild without resetting loaded stats when selectedGuild prop changes to match it', async () => {
  api.players.mockResolvedValue(disambiguated)
  const view = renderHook(
    ({ selectedGuild, selectedSeason }) =>
      usePlayerStatsController({ ...search, selectedGuild, selectedSeason }),
    { initialProps: { selectedGuild: 'red', selectedSeason: '84' } }
  )
  await act(async () => {})
  await act(async () => view.result.current.selectPlayer('Aster · West'))
  expect(view.result.current.state.selection.pickedGuild).toBe('blue')
  expect(view.result.current.state.stats).toBeTruthy()
  expect(view.result.current.state.status).toBe('success')
  const callsBefore = api.stats.mock.calls.length

  await act(async () =>
    view.rerender({ selectedGuild: 'blue', selectedSeason: '84' })
  )
  expect(view.result.current.state.selection.pickedGuild).toBeUndefined()
  expect(view.result.current.state.selection.guild).toBe('blue')
  expect(view.result.current.state.stats).toBeTruthy()
  expect(view.result.current.state.status).toBe('success')
  expect(api.stats).toHaveBeenCalledTimes(callsBefore)
})

it('does not get stuck loading when selectedGuild changes to match pickedGuild without waiting for directory', async () => {
  api.players.mockResolvedValue(disambiguated)
  const view = renderHook(
    ({ selectedGuild, selectedSeason }) =>
      usePlayerStatsController({
        ...search,
        initialSearch: 'Aster',
        hasExplicitGuild: true,
        selectedGuild,
        selectedSeason
      }),
    { initialProps: { selectedGuild: 'red', selectedSeason: '84' } }
  )
  await act(async () => {})
  await act(async () => view.result.current.selectPlayer('Aster · West'))
  expect(api.stats).toHaveBeenLastCalledWith('Aster', 'blue', '84')
  expect(view.result.current.state.selection.pickedGuild).toBe('blue')
  expect(view.result.current.state.stats).toBeTruthy()
  expect(view.result.current.state.status).toBe('success')
  const callsBefore = api.stats.mock.calls.length

  await act(async () =>
    view.rerender({ selectedGuild: 'blue', selectedSeason: '84' })
  )
  expect(view.result.current.state.selection.pickedGuild).toBeUndefined()
  expect(view.result.current.state.selection.guild).toBe('blue')
  expect(view.result.current.state.stats).toBeTruthy()
  expect(view.result.current.state.status).toBe('success')
  expect(api.stats).toHaveBeenCalledTimes(callsBefore)
})

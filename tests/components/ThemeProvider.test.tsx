import { beforeEach, describe, expect, it, vi } from 'vitest'
vi.mock('@/app/lib/player-mapping-relations', () => ({
  CURRENT_USER_PLAYER_MAPPING: 'player_mapping'
}))
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import type { PlayerMapping } from '@tacticus/app-core/types'
import { ThemeProvider, useTheme } from '@/app/components/ThemeProvider'

const dbMocks = vi.hoisted(() => {
  let saved = ''
  const select = vi.fn(async () => ({
    data: [{ theme_preference: saved }],
    error: null
  }))
  const secondEq = vi.fn(() => ({ select }))
  const firstEq = vi.fn(() => ({ eq: secondEq }))
  const update = vi.fn(({ theme_preference }: { theme_preference: string }) => {
    saved = theme_preference
    return { eq: firstEq }
  })
  const lookup = vi.fn(async (): Promise<{ data: null; error: null }> => ({
    data: null,
    error: null
  }))
  const from = vi.fn(() => ({
    update,
    select: () => ({ eq: () => ({ maybeSingle: lookup }) })
  }))
  const dbClient = vi.fn(() => ({ from }))

  return {
    dbClient,
    firstEq,
    from,
    secondEq,
    lookup,
    select,
    update
  }
})

vi.mock('@/app/lib/db/client', () => ({
  assertClientSession: vi.fn(),
  dbClient: dbMocks.dbClient
}))

const profile = {
  user_id: 'user-1',
  guild_code: 'TEST',
  role: 'member',
  theme_preference: 'dark'
} as PlayerMapping

function ThemeProbe() {
  const {
    currentThemeCode,
    activeThemeChoice,
    resetToGuildTheme,
    setTheme,
    previewTheme,
    themeSaveState
  } = useTheme()

  return (
    <>
      <div data-testid="theme-code">{currentThemeCode}</div>
      <div data-testid="choice">{activeThemeChoice}</div>
      <div data-testid="sync">{themeSaveState}</div>
      <button onClick={() => previewTheme('IW')}>Try faction</button>
      <button onClick={() => previewTheme('light')}>Try light</button>
      <button onClick={() => previewTheme(null)}>Cancel</button>
      <button onClick={() => void setTheme('visitor')}>Visitor</button>
      <button onClick={() => void setTheme('light')}>Set light</button>
      <button onClick={() => void resetToGuildTheme()}>Reset guild</button>
    </>
  )
}

describe('ThemeProvider', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    window.localStorage.clear()
  })

  it('does not create the database client during initial theme render', async () => {
    render(
      <ThemeProvider profile={profile}>
        <ThemeProbe />
      </ThemeProvider>
    )

    await waitFor(() => {
      expect(screen.getByTestId('theme-code')).toHaveTextContent('dark')
    })
    expect(dbMocks.dbClient).not.toHaveBeenCalled()
  })

  it('saves explicit theme preferences through the lazy database client', async () => {
    render(
      <ThemeProvider profile={profile}>
        <ThemeProbe />
      </ThemeProvider>
    )

    fireEvent.click(screen.getByRole('button', { name: /set light/i }))

    await waitFor(() => {
      expect(dbMocks.dbClient).toHaveBeenCalledTimes(1)
    })
    expect(dbMocks.from).toHaveBeenCalledWith('player_mapping')
    expect(dbMocks.update).toHaveBeenCalledWith({
      theme_preference: 'light'
    })
    expect(dbMocks.firstEq).toHaveBeenCalledWith('user_id', 'user-1')
    expect(dbMocks.secondEq).toHaveBeenCalledWith('is_current', true)
  })

  it('resets to the guild theme through the lazy database client', async () => {
    render(
      <ThemeProvider profile={profile}>
        <ThemeProbe />
      </ThemeProvider>
    )

    fireEvent.click(screen.getByRole('button', { name: /reset guild/i }))

    await waitFor(() => {
      expect(dbMocks.update).toHaveBeenCalledTimes(1)
    })
    expect(screen.getByTestId('theme-code')).toHaveTextContent('TEST')
    expect(screen.getByTestId('choice')).toHaveTextContent('guild')
    expect(dbMocks.update).toHaveBeenCalledWith({
      theme_preference: 'guild'
    })
  })

  function start() {
    return render(
      <ThemeProvider profile={profile}>
        <ThemeProbe />
      </ThemeProvider>
    )
  }
  function press(name: string) {
    fireEvent.click(screen.getByRole('button', { name }))
  }
  it('previews and cancels without mutating the active choice or browser storage', async () => {
    start()
    press('Try light')
    await waitFor(() =>
      expect(document.documentElement.dataset.theme).toBe('light')
    )
    expect(screen.getByTestId('choice')).toHaveTextContent('dark')
    expect(localStorage.getItem('theme-override')).toBeNull()
    press('Cancel')
    await waitFor(() =>
      expect(document.documentElement.dataset.theme).toBe('dark')
    )
    expect(dbMocks.update).not.toHaveBeenCalled()
  })
  it('ignores a late guild lookup when a newer preview is visible', async () => {
    let finish!: (v: { data: null; error: null }) => void
    dbMocks.lookup.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finish = resolve
        })
    )
    start()
    press('Try faction')
    await waitFor(() => expect(dbMocks.lookup).toHaveBeenCalled())
    press('Try light')
    await waitFor(() =>
      expect(document.documentElement.dataset.theme).toBe('light')
    )
    finish({ data: null, error: null })
    await new Promise((resolve) => setTimeout(resolve, 10))
    expect(
      document.documentElement.style.getPropertyValue('--dropdown-bg-solid')
    ).toBe('#ffffff')
    expect(document.documentElement.dataset.theme).toBe('light')
  })
  it('keeps following the selected guild even while the initial profile is stale', async () => {
    const { rerender } = start()
    press('Set light')
    await waitFor(() =>
      expect(screen.getByTestId('sync')).toHaveTextContent('saved')
    )
    press('Reset guild')
    await waitFor(() =>
      expect(screen.getByTestId('sync')).toHaveTextContent('saved')
    )
    rerender(
      <ThemeProvider profile={profile} selectedGuild="EXAMPLE">
        <ThemeProbe />
      </ThemeProvider>
    )
    expect(screen.getByTestId('theme-code')).toHaveTextContent('EXAMPLE')
    expect(localStorage.getItem('theme-override')).toBe('null')
  })
  it('reports no matching profile as a local change and permits retry', async () => {
    dbMocks.select.mockResolvedValueOnce({ data: [], error: null })
    start()
    press('Set light')
    await waitFor(() =>
      expect(screen.getByTestId('sync')).toHaveTextContent('failed')
    )
    expect(screen.getByTestId('choice')).toHaveTextContent('light')
    expect(dbMocks.select).toHaveBeenCalledWith('theme_preference')
    press('Set light')
    await waitFor(() =>
      expect(screen.getByTestId('sync')).toHaveTextContent('saved')
    )
    expect(dbMocks.update).toHaveBeenCalledTimes(2)
  })
  it('does not save an unavailable theme', () => {
    start()
    press('Visitor')
    expect(screen.getByTestId('choice')).toHaveTextContent('dark')
    expect(dbMocks.update).not.toHaveBeenCalled()
  })
})

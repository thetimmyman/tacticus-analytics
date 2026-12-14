import React from 'react'
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import {
  render,
  screen,
  waitFor,
  within,
  fireEvent
} from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'

// PostgREST returns these columns lowercase; camelCase reads yield NaN.

const rpcMock = vi.fn()

vi.mock('@/app/lib/db/client', () => ({
  assertClientSession: vi.fn(),
  dbClient: () => ({ rpc: rpcMock })
}))

vi.mock(
  '@/app/(dashboard)/leaderboards/hooks/useGuildLeaderboardContext',
  () => ({
    useGuildLeaderboardContext: () => ({
      data: {
        season: '105',
        guildDisplayName: 'Test Guild'
      },
      isLoading: false,
      error: null
    })
  })
)

import MyGuildTab, {
  normalizeMetaAnalysisRows
} from '@/app/(dashboard)/meta-atlas/components/MyGuildTab'

const LOWERCASE_RPC_ROW = {
  bossname: 'Ghazghkull',
  encounterindex: 1,
  teamcomposition: {
    heroDetails: 'Actus,Aleph-Null',
    machineOfWarDetails: 'MoWName'
  },
  avgdamage: 123456,
  maxdamage: 222222,
  battlecount: 7,
  winrate: 85,
  consistency: 12,
  categories: ['Mech', 'Ranged']
}

function wrapper({ children }: { children: React.ReactNode }) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } }
  })
  return (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  )
}

describe('MyGuildTab RPC key-casing (Phase 1b)', () => {
  beforeEach(() => {
    rpcMock.mockResolvedValue({ data: [LOWERCASE_RPC_ROW], error: null })
  })

  afterEach(() => {
    vi.clearAllMocks()
  })

  it('normalizes LOWERCASE PostgREST columns to real numbers, not NaN', () => {
    const entry = normalizeMetaAnalysisRows([LOWERCASE_RPC_ROW])[0]!

    expect(entry.avgDamage).toBe(123456)
    expect(entry.maxDamage).toBe(222222)
    expect(entry.battleCount).toBe(7)
    expect(entry.winRate).toBe(85)
    expect(entry.consistency).toBe(12)
    expect(entry.encounterIndex).toBe(1)

    expect(Number.isNaN(entry.avgDamage)).toBe(false)
    expect(Number.isNaN(entry.battleCount)).toBe(false)
    expect(Number.isNaN(entry.winRate)).toBe(false)
    expect(Number.isNaN(entry.consistency)).toBe(false)
    expect(Number.isNaN(entry.encounterIndex)).toBe(false)

    expect(entry.bossName).toBe('Ghazghkull')
    expect(entry.teamComposition?.heroDetails).toBe('Actus,Aleph-Null')
    expect(entry.teamComposition?.machineOfWarDetails).toBe('MoWName')
    expect(entry.categories).toEqual(['Mech', 'Ranged'])
  })

  it('renders formatted metric values (no NaN) from a lowercase RPC row', async () => {
    render(<MyGuildTab guildCode="ABC123" />, { wrapper })

    await waitFor(() => {
      expect(screen.getAllByText('7').length).toBeGreaterThan(0)
    })

    expect(screen.queryByText(/NaN/)).toBeNull()
  })

  it('renders the empty state and skips the RPC when guildCode is empty', () => {
    render(<MyGuildTab guildCode="" />, { wrapper })

    expect(screen.getByText(/Join a guild to see your guild/i)).toBeTruthy()
    expect(rpcMock).not.toHaveBeenCalled()
  })
  it('compares locally after a single season read and carries guild and season to the report', async () => {
    rpcMock.mockResolvedValueOnce({
      data: [
        LOWERCASE_RPC_ROW,
        {
          ...LOWERCASE_RPC_ROW,
          bossname: 'Other',
          encounterindex: 0,
          avgdamage: 452100
        }
      ],
      error: null
    })
    render(<MyGuildTab guildCode="EXAMPLE" season="112" />, { wrapper })
    const fight = await screen.findByRole('combobox', { name: 'Encounter' })
    expect(rpcMock).toHaveBeenCalledWith('get_guild_meta_analysis', {
      p_guild_code: 'EXAMPLE',
      p_season: '112',
      p_boss_name: undefined
    })
    const option = within(fight).getByRole('option', {
      name: /Prime 1/
    }) as HTMLOptionElement
    fireEvent.change(fight, { target: { value: option.value } })
    expect(screen.queryByText('452,100')).toBeNull()
    expect(screen.getByText('123,456')).toBeTruthy()
    expect(screen.getByText('85%')).toBeTruthy()
    expect(screen.getByText('12%')).toBeTruthy()
    expect(screen.getByText('Finish rate')).toBeTruthy()
    expect(screen.getByText('Variation', { selector: 'dt' })).toBeTruthy()
    expect(screen.queryByText('Win Rate')).toBeNull()
    const link = screen.getByRole('link', { name: /Ghazghkull/i })
    expect(
      Object.fromEntries(
        new URL(link.getAttribute('href')!, 'https://example.org').searchParams
      )
    ).toEqual({ guild: 'EXAMPLE', season: '112', boss: 'Ghazghkull' })
    expect(rpcMock).toHaveBeenCalledTimes(1)
  })
  it('recovers after the membership check fails without displaying database errors', async () => {
    rpcMock.mockResolvedValueOnce({
      data: null,
      error: { message: 'Access denied: internal context' }
    })
    render(<MyGuildTab guildCode="EXAMPLE" season="101" />, { wrapper })
    expect((await screen.findByRole('alert')).textContent).toContain(
      'current member'
    )
    expect(screen.queryByText(/internal context/)).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Retry guild results' }))
    expect(await screen.findByText('123,456')).toBeTruthy()
    expect(rpcMock).toHaveBeenCalledTimes(2)
  })
  it('keeps original encounter ranks after search and clears empty filters without another read', async () => {
    rpcMock.mockResolvedValueOnce({
      data: [
        LOWERCASE_RPC_ROW,
        {
          ...LOWERCASE_RPC_ROW,
          avgdamage: 54321,
          teamcomposition: {
            heroDetails: JSON.stringify([{ unitId: 'Example' }])
          }
        }
      ],
      error: null
    })
    render(<MyGuildTab guildCode="EXAMPLE" />, { wrapper })
    const field = await screen.findByRole('searchbox', {
      name: 'Search lineups'
    })
    fireEvent.change(field, { target: { value: 'Example' } })
    expect(screen.getByText('#2')).toBeTruthy()
    expect(screen.queryByText('#1')).toBeNull()
    fireEvent.change(field, { target: { value: 'Unknown example' } })
    expect(screen.getByText('No matching lineups')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Reset filters' }))
    expect(screen.getByText('#1')).toBeTruthy()
    expect(rpcMock).toHaveBeenCalledTimes(1)
  })
  it('distinguishes an empty result from a failed request', async () => {
    rpcMock.mockResolvedValueOnce({ data: [], error: null })
    render(<MyGuildTab guildCode="EXAMPLE" />, { wrapper })
    expect(await screen.findByText('No qualifying lineups')).toBeTruthy()
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('compares two lineups with a shared machine, swaps the choices and closes without a new read', async () => {
    const example = (name: string, avgdamage: number) => ({
      ...LOWERCASE_RPC_ROW,
      avgdamage,
      teamcomposition: {
        heroDetails: JSON.stringify([
          { unitId: 'Shared Hero' },
          { unitId: name }
        ]),
        machineOfWarDetails: JSON.stringify({ unitId: 'Engine' })
      }
    })
    rpcMock.mockResolvedValueOnce({
      data: [
        example('Alpha', 85000),
        example('Bravo', 64000),
        example('Gamma', 80000)
      ],
      error: null
    })
    render(<MyGuildTab guildCode="EXAMPLE" season="110" />, { wrapper })
    fireEvent.click(
      await screen.findByRole('button', { name: /Compare Ghazghkull/ })
    )
    const dialog = await screen.findByRole('dialog', {
      name: 'Compare guild lineups'
    })
    expect(within(dialog).getByText('Shared Hero, Engine')).toBeTruthy()
    expect(
      within(dialog).getByText('A averaged 5,000 more damage per battle.')
    ).toBeTruthy()
    const select = within(dialog).getByRole('combobox', { name: 'Lineup B' })
    fireEvent.change(select, { target: { value: '2' } })
    expect(
      within(dialog).getByText('A averaged 21,000 more damage per battle.')
    ).toBeTruthy()
    fireEvent.change(select, { target: { value: '0' } })
    expect(
      within(dialog).getByText('B averaged 21,000 more damage per battle.')
    ).toBeTruthy()
    fireEvent.click(
      within(dialog).getByRole('button', { name: 'Close comparison' })
    )
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(rpcMock).toHaveBeenCalledTimes(1)
  })
})

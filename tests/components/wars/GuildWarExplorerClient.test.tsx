import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, within, fireEvent } from '@testing-library/react'
import { QueryClientProvider, QueryClient } from '@tanstack/react-query'
import GuildWarExplorerClient from '@/app/(dashboard)/war-explorer/GuildWarExplorerClient'

let params = new URLSearchParams()
const navigate = vi.fn()
vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace: navigate, push: navigate }),
  useSearchParams: () => params
}))

const MATCH_ROW = {
  id: 'match-1',
  war_id: 'war-1',
  guild_code: 'atk1',
  opponent_guild_code: 'opp1',
  opponent_guild_name: 'Sample Rivals',
  war_status: 'completed',
  war_result: 'win',
  guild_score: 5000,
  opponent_score: 3200,
  war_start_date: '2026-07-01T00:00:00Z',
  war_end_date: '2026-07-03T00:00:00Z',
  war_season: 1
}

const ATTEMPT_ROW = {
  id: 'attempt-1',
  war_id: 'war-1',
  guild_code: 'atk1',
  is_guild_member: true,
  attacker_team_index: 0,
  attacker_guild_name: 'Sample Guild',
  player_id: 'player-1',
  player_name: 'Example Pilot',
  defender_player_name: 'Sample Target',
  attempt_number: 3,
  guild_war_zones: { zone_type: 'ComsStation', zone_number: 5 },
  attempt_status: 'completed',
  attempt_result: 'win',
  attempt_debuff: 2,
  score_earned: 4500,
  attempt_start_time: '2026-07-02T00:00:00Z',
  zone_id: 'zone-1'
}

// No legacy `zone_name`, proving the column renders a derived name.
const ZONE_ROW = {
  id: 'zone-1',
  war_id: 'war-1',
  guild_code: 'atk1',
  zone_number: 5,
  zone_type: 'ComsStation',
  zone_status: 'completed',
  assigned_players: ['Example Pilot'],
  guild_war_player_attempts: [
    { score_earned: 4500, is_guild_member: true },
    { score_earned: 0, is_guild_member: false }
  ],
  updated_at: '2026-07-02T00:00:00Z'
}

let matches: Array<
  Omit<typeof MATCH_ROW, 'opponent_guild_code' | 'guild_score'> & {
    opponent_guild_code: string | null
    guild_score: number | null
  }
>
const record = vi.fn()
const data = (table: string) => {
  if (table === 'guild_war_matches') return matches
  if (table === 'guild_war_player_attempts') return [ATTEMPT_ROW]
  if (table === 'guild_war_zones') return [ZONE_ROW]
  throw new Error('Unexpected table ' + table)
}
function query(table: string) {
  const result = {
    select: (...args: unknown[]) => {
      record('select', table, ...args)
      return result
    },
    eq: (...args: unknown[]) => {
      record('eq', table, ...args)
      return result
    },
    order: (...args: unknown[]) => {
      record('order', table, ...args)
      return result
    },
    range: (...args: unknown[]) => {
      record('range', table, ...args)
      return result
    },
    or: (...args: unknown[]) => {
      record('or', table, ...args)
      return result
    },
    abortSignal: () => result,
    then: (resolve: (output: unknown) => unknown) => {
      const rows = data(table)
      return Promise.resolve({
        data: rows,
        error: null,
        count: table === 'guild_war_player_attempts' ? 51 : rows.length
      }).then(resolve)
    }
  }
  return result
}
const db = { from: query }
vi.mock('@/app/lib/db/client', () => ({
  assertClientSession: vi.fn(),
  dbClient: () => db
}))
function mount(search = '') {
  params = new URLSearchParams(search)
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } }
  })
  return render(
    <QueryClientProvider client={client}>
      <GuildWarExplorerClient guildCode="atk1" />
    </QueryClientProvider>
  )
}
async function readTable(label: string, headers: string[]) {
  const table = await screen.findByRole('table', { name: label })
  expect(
    within(table)
      .getAllByRole('columnheader')
      .map((h) => h.textContent)
  ).toEqual(headers)
  const row = within(table).getAllByRole('row')[1]!
  expect(within(row).getByRole('rowheader').getAttribute('scope')).toBe('row')
  return row
}
describe('GuildWarExplorerClient', () => {
  beforeEach(() => {
    matches = [MATCH_ROW]
    vi.clearAllMocks()
  })
  it('names an opponent with no code, scopes reads and links to that exact match', async () => {
    matches = [{ ...MATCH_ROW, opponent_guild_code: null }]
    mount('season=112')
    const row = await readTable('War results', [
      'Opponent',
      'Guild vs opponent',
      'Result',
      'Started',
      'Explore'
    ])
    expect(row.textContent).toContain('Sample Rivals')
    expect(row.textContent).toContain('5,000')
    expect(row.textContent).toContain('3,200')
    expect(row.textContent).toContain('Win')
    expect(
      within(row)
        .getByRole('link', { name: /Report/ })
        .getAttribute('href')
    ).toBe('/wars/war-1?season=112')
    expect(record).toHaveBeenCalledWith(
      'eq',
      'guild_war_matches',
      'guild_code',
      'atk1'
    )
    fireEvent.click(within(row).getByRole('button', { name: /Activity/ }))
    expect(navigate).toHaveBeenCalledWith(
      '/war-explorer?season=112&tab=activity&war=war-1',
      { scroll: false }
    )
  })
  it('never calls a missing score zero or a cancelled match a win', async () => {
    matches = [{ ...MATCH_ROW, war_status: 'cancelled', guild_score: null }]
    mount()
    const table = await screen.findByRole('table')
    expect(table.textContent).toContain('Cancelled')
    expect(table.textContent).not.toContain('Win')
    expect(table.textContent).toContain('—')
  })
  it('keeps a shared page, side and deterministic ordering on the server', async () => {
    mount('tab=activity&page=2&filter=guild&sort=score&war=war-1&q=Pilot')
    const row = await readTable('Player activity', [
      'Attacker',
      'Defender',
      'Result',
      'Points',
      'Debuff',
      'Time',
      'Match'
    ])
    for (const value of [
      'Example Pilot',
      'Your guild',
      'Sample Target',
      'Zone 5',
      'Win',
      '4,500',
      '2',
      'Vox-Station'
    ])
      expect(row.textContent).toContain(value)
    const table = 'guild_war_player_attempts'
    expect(record).toHaveBeenCalledWith('range', table, 50, 74)
    expect(record).toHaveBeenCalledWith('eq', table, 'war_id', 'war-1')
    expect(record).toHaveBeenCalledWith('eq', table, 'is_guild_member', true)
    expect(record).toHaveBeenCalledWith('eq', table, 'guild_code', 'atk1')
    expect(record).toHaveBeenCalledWith(
      'order',
      table,
      'score_earned',
      expect.objectContaining({ ascending: false })
    )
    expect(record).toHaveBeenCalledWith(
      'or',
      table,
      expect.stringContaining('Pilot')
    )
    expect(navigate).not.toHaveBeenCalled()
  })
  it('names zones from their type, links the board and totals each side from current attempts', async () => {
    mount('tab=zones&season=112')
    const row = await readTable('Zone assignments', [
      'Zone',
      'Status',
      'Assigned players',
      'Your attacks',
      'Opponent attacks',
      'Board'
    ])
    for (const value of [
      '5',
      'Vox-Station',
      'Completed',
      'Example Pilot',
      '4,500',
      '0'
    ])
      expect(row.textContent).toContain(value)
    expect(row.textContent).not.toContain('ComsStation')
    expect(within(row).getByRole('link').getAttribute('href')).toBe(
      '/wars/war-1/board?season=112'
    )
    expect(record).toHaveBeenCalledWith(
      'select',
      'guild_war_zones',
      expect.stringContaining('guild_war_player_attempts('),
      { count: 'exact' }
    )
  })
})

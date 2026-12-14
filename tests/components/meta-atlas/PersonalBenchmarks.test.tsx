import { act, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, it, expect, vi } from 'vitest'
import { renderWithProviders } from '../../utils/render'
import { PersonalBenchmarksSection } from '@/app/(dashboard)/meta-atlas/components/PersonalBenchmarksSection'
import { compareLineups } from '@/app/lib/meta/performance-comparison'

afterEach(() => vi.unstubAllGlobals())

const lineup = {
  team_hash: 'one',
  team_composition: 'Alpha, Beta',
  meta_team: 'Other',
  rarity: 'Mythic',
  rarity_set: 'M3',
  set_num: 3,
  boss_type: 'Magnus',
  boss_name: 'Abraxas',
  encounter_index: 1,
  attack_count: 6,
  avg_damage: 240000
}
function report(
  player_name = 'First',
  season = '42',
  mode: 'full' | 'empty' | 'small' | 'missing' | 'even' = 'full'
) {
  const teams =
    mode === 'empty'
      ? []
      : mode === 'small'
        ? [{ ...lineup, attack_count: 2 }]
        : mode === 'even'
          ? [{ ...lineup, avg_damage: 300000 }]
          : Array.from({ length: 14 }, (_, i) => ({
              ...lineup,
              team_hash: String(i),
              team_composition: 'Alpha, Unit ' + i,
              avg_damage: i === 13 ? 350000 : 240000 + i * 100
            }))
  return Response.json({
    player_name,
    season,
    guild_code: 'EXAMPLE',
    ...compareLineups(
      teams,
      mode === 'missing'
        ? []
        : teams.map((row) => ({
            ...row,
            season,
            damage_avg: 300000,
            damage_p75: 350000,
            damage_p90: 375000,
            attack_count: 38
          })),
      { season, minAttacks: 3, minGapPct: 10, limit: 10 }
    )
  })
}
const view = (
  season = '42',
  userDisplayName = 'First',
  guildCode = 'EXAMPLE'
) => (
  <PersonalBenchmarksSection
    season={season}
    userDisplayName={userDisplayName}
    guildCode={guildCode}
    heroMappings={new Map()}
  />
)
const subject = (name = 'First', season = '42') =>
  screen.findByRole('heading', { name: name + ' · Season ' + season })
const button = (name: string) => screen.getByRole('button', { name })
const enter = (name: string) =>
  fireEvent.change(screen.getByRole('textbox', { name: 'Guild player' }), {
    target: { value: name }
  })

describe('Player benchmarks', () => {
  it('serves every eligible comparison, even past the shortlist, and carries the selected stage to teams', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce(report()))
    renderWithProviders(view())
    await subject()
    const results = await screen.findByRole('list', {
      name: 'Lineup comparisons'
    })
    expect(within(results).getAllByRole('listitem')).toHaveLength(14)
    fireEvent.click(screen.getByRole('radio', { name: 'Gaps' }))
    expect(within(results).getAllByRole('listitem')).toHaveLength(13)
    const row = within(results).getAllByRole('listitem')[0]!
    expect(row.textContent).toContain('Prime 1')
    expect(row.textContent).toContain('240,000')
    expect(row.textContent).toContain('38 attacks')
    const target = new URL(
      within(row).getByRole('link').getAttribute('href')!,
      'https://example.org'
    )
    expect(Object.fromEntries(target.searchParams)).toEqual({
      boss: 'Magnus',
      season: '42',
      rarity: 'M3'
    })
    fireEvent.click(screen.getByRole('radio', { name: 'At or above' }))
    expect(within(results).getAllByRole('listitem')).toHaveLength(1)
    expect(results.textContent).toContain('350,000')
  })
  it('submits an exact name, retains it across seasons and restores the signed-in player', async () => {
    const read = vi
      .fn()
      .mockResolvedValueOnce(report())
      .mockResolvedValueOnce(report('Second & Co'))
      .mockResolvedValueOnce(report('Second & Co', '43'))
      .mockResolvedValueOnce(report('First', '43'))
    vi.stubGlobal('fetch', read)
    const page = renderWithProviders(view())
    await subject()
    enter(' Second & Co ')
    await subject()
    expect(read).toHaveBeenCalledTimes(1)
    fireEvent.click(button('Analyze'))
    await subject('Second & Co')
    expect(read.mock.calls[1]?.[0]).toContain('player_name=Second+%26+Co')
    page.rerender(view('43'))
    await subject('Second & Co', '43')
    expect(read.mock.calls[2]?.[0]).toContain('season=43')
    fireEvent.click(button('My results'))
    await subject('First', '43')
    expect(read).toHaveBeenCalledTimes(4)
  })
  it('cancels stale requests and ignores late results', async () => {
    let finish!: (value: Response) => void
    const read = vi
      .fn()
      .mockReturnValueOnce(
        new Promise<Response>((resolve) => {
          finish = resolve
        })
      )
      .mockResolvedValueOnce(report('Second'))
    vi.stubGlobal('fetch', read)
    renderWithProviders(view())
    await waitFor(() => expect(read).toHaveBeenCalledTimes(1))
    enter('Second')
    fireEvent.click(button('Analyze'))
    await subject('Second')
    expect(read.mock.calls[0]?.[1].signal.aborted).toBe(true)
    await act(async () => finish(report()))
    expect(
      screen.queryByRole('heading', { name: 'First · Season 42' })
    ).toBeNull()
  })
  it('requests no data without a guild or player', () => {
    const read = vi.fn()
    vi.stubGlobal('fetch', read)
    const page = renderWithProviders(view('42', 'First', ''))
    expect(screen.getByText(/Join a guild/)).toBeTruthy()
    page.rerender(view('42', ''))
    expect(screen.getByRole('textbox', { name: 'Guild player' })).toBeTruthy()
    expect(read).not.toHaveBeenCalled()
  })
  it.each(['empty', 'small', 'missing', 'even'] as const)(
    'explains a %s comparison independently of the others',
    async (mode) => {
      vi.stubGlobal(
        'fetch',
        vi.fn().mockResolvedValueOnce(report('First', '42', mode))
      )
      renderWithProviders(view())
      const text = {
        empty: 'No lineup history',
        small: 'More attacks needed',
        missing: 'No matching benchmark',
        even: 'No gaps of 10% or more'
      }[mode]
      expect(await screen.findByText(text)).toBeTruthy()
      if (mode !== 'even') expect(screen.queryByText(/No gaps/)).toBeNull()
    }
  )
  it.each([503, 200, 403])(
    'separates failures and missing access from zero gaps (%i)',
    async (status) => {
      const read = vi
        .fn()
        .mockResolvedValueOnce(
          status === 200
            ? report('Unexpected')
            : Response.json({ error: 'unavailable' }, { status })
        )
        .mockResolvedValueOnce(report())
      vi.stubGlobal('fetch', read)
      renderWithProviders(view())
      const alert = await screen.findByRole('alert')
      expect(alert.textContent).toContain(status === 403 ? 'access' : 'load')
      expect(
        screen.queryByRole('list', { name: 'Lineup comparisons' })
      ).toBeNull()
      fireEvent.click(button('Retry comparison'))
      await subject()
    }
  )
})

import { act, fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { renderWithProviders } from '@/tests/utils/render'
import { GuildTeamsClient } from '@/app/(dashboard)/guild-teams/GuildTeamsClient'

const { client, wide } = vi.hoisted(() => ({
  client: { rpc: vi.fn() },
  wide: vi.fn(() => false)
}))
vi.mock('@/app/lib/db/client', () => ({ dbClient: () => client }))
vi.mock('@/app/lib/hooks/useMediaQuery', () => ({ useMediaQuery: wide }))
vi.mock('@/app/hooks/useMemberLabels', () => ({
  useMemberLabels: () => ({ labelFor: (name: string) => name })
}))
vi.mock('next/navigation', () => ({ usePathname: () => '/guild-teams' }))

const base = {
  pageTitle: 'Guild Meta Tracker',
  guildCode: 'EXAMPLE',
  heroMappings: {
    admecRuststalker: {
      id: 1,
      unit_id: 'admecRuststalker',
      display_name: 'Example Core',
      category: 'hero',
      web_icon_url: null
    },
    tauCrisis: {
      id: 2,
      unit_id: 'tauCrisis',
      display_name: 'Example Support',
      category: 'hero',
      web_icon_url: null
    }
  }
}
const entry = {
  player_display_name: 'Example Atlas',
  unit_id: 'admecRuststalker',
  guild_role: 'Leader',
  progression_index: 12,
  stars: 8,
  rank_name: 'Diamond I',
  xp_level: 40,
  active_ability_level: 35,
  passive_ability_level: 30
}
const ready = {
  data: [
    entry,
    {
      ...entry,
      player_display_name: 'Example Cedar',
      guild_role: 'member',
      rank_name: 'Bronze II',
      stars: 0,
      progression_index: 0
    }
  ],
  error: null
}
const failed = { data: null, error: { message: 'raw technical error' } }

beforeEach(() => {
  wide.mockReturnValue(false)
  client.rpc.mockReset().mockResolvedValue(ready)
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: string) =>
      Response.json(
        input.includes('/tokens')
          ? [
              {
                display_name: 'Example Atlas',
                tokens_available: null,
                bombs_available_live: null
              }
            ]
          : { teams: [] }
      )
    )
  )
})
afterEach(() => vi.unstubAllGlobals())

it('can order the phone view by a character and filters by named progression and role', async () => {
  const messages = vi.spyOn(console, 'error')
  const user = userEvent.setup()
  renderWithProviders(<GuildTeamsClient {...base} />)
  await screen.findByText('Example Atlas')
  expect(messages.mock.calls.flat().join(' ')).not.toContain(
    'two children with the same key'
  )
  messages.mockRestore()
  expect(screen.queryByText(/bomb used/i)).toBeNull()
  const sort = screen.getByRole('combobox', { name: 'Sort members by' })
  await user.selectOptions(sort, 'admecRuststalker')
  expect(sort).toHaveValue('admecRuststalker')
  await user.click(screen.getByRole('button', { name: /Filters/ }))
  await user.selectOptions(screen.getByLabelText('Minimum rarity'), '12')
  expect(screen.getByText('Example Atlas')).toBeVisible()
  expect(screen.queryByText('Example Cedar')).toBeNull()
  await user.selectOptions(screen.getByLabelText('Role'), 'leader')
  expect(screen.getByText('Example Atlas')).toBeVisible()
  await user.selectOptions(screen.getByLabelText('Role'), 'member')
  expect(screen.getByText('No matching members')).toBeVisible()
  await user.click(screen.getByRole('button', { name: 'Clear filters' }))
  expect(screen.getByText('Example Cedar')).toBeVisible()
})

it('recovers from a failed read and retains useful rows if a subsequent refresh fails', async () => {
  const user = userEvent.setup()
  client.rpc
    .mockResolvedValueOnce(failed)
    .mockResolvedValueOnce(ready)
    .mockResolvedValue(failed)
  renderWithProviders(<GuildTeamsClient {...base} />)
  await user.click(await screen.findByRole('button', { name: 'Retry roster' }))
  await screen.findByText('Example Atlas')
  await user.click(screen.getByRole('button', { name: 'Refresh' }))
  expect(await screen.findByText(/last successful/i)).toBeVisible()
  expect(screen.getByText('Example Atlas')).toBeVisible()
  expect(screen.queryByText(/raw technical error/)).toBeNull()
})

it('does not show an old team when a late selection finishes first', async () => {
  const user = userEvent.setup()
  let finish: (result: typeof ready) => void = () => {}
  client.rpc
    .mockReturnValueOnce(
      new Promise<typeof ready>((resolve) => {
        finish = resolve
      })
    )
    .mockResolvedValue({
      data: [
        { ...entry, unit_id: 'tauCrisis', player_display_name: 'Example Lake' }
      ],
      error: null
    })
  renderWithProviders(<GuildTeamsClient {...base} />)
  await waitFor(() => expect(client.rpc).toHaveBeenCalled())
  await user.selectOptions(
    screen.getByRole('combobox', { name: 'Raid team' }),
    'battlesuits'
  )
  await screen.findByText('Example Lake')
  await act(async () => {
    finish(ready)
  })
  expect(screen.queryByText('Example Atlas')).toBeNull()
  expect(screen.getByText('Example Lake')).toBeVisible()
})

it('keeps the local builder local and preserves canonical weighted scores', async () => {
  wide.mockReturnValue(true)
  const user = userEvent.setup()
  const mappings = {
    ...base.heroMappings,
    absent: {
      ...base.heroMappings.tauCrisis,
      id: 3,
      unit_id: 'absent',
      display_name: 'Example Missing'
    }
  }
  client.rpc.mockResolvedValue({
    data: [
      entry,
      {
        ...entry,
        unit_id: 'tauCrisis',
        progression_index: 19,
        rank_name: 'Mythic III',
        xp_level: 55,
        active_ability_level: 55
      }
    ],
    error: null
  })
  renderWithProviders(
    <GuildTeamsClient {...base} heroMappings={mappings} desktopMode />
  )
  await screen.findByText('Example Atlas')
  await user.click(screen.getByRole('button', { name: 'Custom' }))
  expect(screen.queryByLabelText('Saved team name')).toBeNull()
  expect(screen.queryByTestId('local-team-score')).toBeNull()
  await user.click(screen.getByRole('button', { name: 'Add Hero to Core' }))
  const picker = await screen.findByRole('dialog')
  fireEvent.change(within(picker).getByRole('searchbox'), {
    target: { value: 'core' }
  })
  await user.click(within(picker).getByRole('button', { name: /Example Core/ }))
  expect(
    (await screen.findAllByTestId('local-team-score'))[0]
  ).toHaveTextContent('Team score: 12665')
  for (const [tier, name, expected] of [
    ['Secondary', 'Example Support', 22668],
    ['Tertiary', 'Example Missing', 22667]
  ] as const) {
    await user.click(
      screen.getByRole('button', { name: 'Add Hero to ' + tier })
    )
    const list = await screen.findByRole('dialog')
    await user.click(within(list).getByRole('button', { name }))
    await waitFor(() =>
      expect(screen.getByTestId('local-team-score')).toHaveTextContent(
        'Team score: ' + expected
      )
    )
  }
  expect(screen.getByText('A:35 P:30')).toBeVisible()
  expect(screen.getByText('A:55 P:30')).toBeVisible()
  expect(screen.getByText('L55')).toBeVisible()
  expect(fetch).not.toHaveBeenCalled()
  for (const name of ['Example Core', 'Example Support', 'Example Missing']) {
    await user.click(screen.getByRole('button', { name: 'Remove ' + name }))
  }
  expect(screen.queryByTestId('local-team-score')).toBeNull()
})

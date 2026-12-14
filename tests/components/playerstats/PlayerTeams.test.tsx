import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, expect, it, vi } from 'vitest'
import { RaidTeamsTab } from '@/app/components/playerstats/RaidTeamsTab'

const { rpc, wide } = vi.hoisted(() => ({
  rpc: vi.fn(),
  wide: vi.fn(() => false)
}))
vi.mock('@/app/lib/db/client', () => ({ dbClient: () => ({ rpc }) }))
vi.mock('@/app/lib/hooks/useMediaQuery', () => ({ useMediaQuery: wide }))

const base = { playerName: 'Example Atlas', guildCode: 'EXAMPLE' }
const entry = {
  player_display_name: 'Example Atlas',
  unit_id: 'admecRuststalker',
  stars: 1,
  progression_index: 1,
  active_ability_level: 10,
  passive_ability_level: 0
}
const result = {
  error: null,
  data: [
    entry,
    { ...entry, unit_id: 'admecDominus', progression_index: 2 },
    {
      ...entry,
      player_display_name: 'Example Cedar',
      unit_id: 'admecMarshall',
      progression_index: 16
    }
  ]
}

beforeEach(() => {
  rpc.mockReset()
  wide.mockReturnValue(false)
})

it('scores only the selected player, preserves tier weights and returns to the chosen team', async () => {
  const user = userEvent.setup()
  rpc.mockResolvedValue(result)
  render(<RaidTeamsTab {...base} />)
  const admech = await screen.findByRole('button', { name: /Admech/ })
  expect(admech).toHaveTextContent('2,015')
  expect(admech).toHaveTextContent(/1\s*\/\s*4 core/i)
  await user.click(admech)
  const detail = screen.getByRole('region', { name: 'Admech roster' })
  expect(within(detail).getByText('Exitor-Rho-1.15/x')).toBeVisible()
  expect(within(detail).getByText('Vitruvius')).toBeVisible()
  await user.click(within(detail).getByRole('button', { name: /Core only/ }))
  expect(within(detail).queryByText('Vitruvius')).toBeNull()
  await user.click(within(detail).getByRole('button', { name: /No data/ }))
  expect(within(detail).queryByText('Exitor-Rho-1.15/x')).toBeNull()
  expect(within(detail).getByText("Tan Gi'da")).toBeVisible()
  await user.keyboard('{Escape}')
  expect(screen.queryByRole('region', { name: 'Admech roster' })).toBeNull()
  expect(screen.getByRole('button', { name: /Admech/ })).toHaveFocus()
  expect(rpc).toHaveBeenCalledTimes(1)
})

it('shows a failed read and retries in place without exposing service messages', async () => {
  const user = userEvent.setup()
  rpc
    .mockResolvedValueOnce({ error: { message: 'raw error' }, data: null })
    .mockResolvedValueOnce(result)
  render(<RaidTeamsTab {...base} />)
  await user.click(await screen.findByRole('button', { name: 'Retry teams' }))
  expect(screen.queryByText('raw error')).toBeNull()
  expect(await screen.findByRole('button', { name: /Admech/ })).toBeVisible()
  expect(rpc).toHaveBeenCalledTimes(2)
})

it('uses a distinct empty state for rows with no matching unit and no reported star count', async () => {
  rpc.mockResolvedValue({
    error: null,
    data: [
      { ...entry, unit_id: null, stars: null },
      { ...entry, player_display_name: 'Example Cedar' }
    ]
  })
  render(<RaidTeamsTab {...base} />)
  expect(await screen.findByText('No team data yet')).toBeVisible()
  expect(screen.queryByRole('button', { name: 'Retry teams' })).toBeNull()
})

it('keeps the ranked list on wide screens and clears the prior report on a player change', async () => {
  wide.mockReturnValue(true)
  rpc
    .mockResolvedValueOnce(result)
    .mockImplementation(() => new Promise(() => {}))
  const { rerender } = render(<RaidTeamsTab {...base} />)
  expect(
    await screen.findByRole('region', { name: 'Admech roster' })
  ).toBeVisible()
  expect(screen.getByRole('button', { name: /Admech/ })).toHaveAttribute(
    'aria-pressed',
    'true'
  )
  rerender(<RaidTeamsTab {...base} playerName="Example Cedar" />)
  expect(screen.queryByText('Exitor-Rho-1.15/x')).toBeNull()
  expect(screen.getByRole('status')).toHaveTextContent(/Loading raid teams/)
})

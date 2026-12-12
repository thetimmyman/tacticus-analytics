import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { PlayerPicker } from '@/app/components/playerstats/PlayerPicker'

afterEach(cleanup)
function picker() {
  const onSelect = vi.fn()
  render(
    <PlayerPicker
      players={[
        'Example Cedar',
        'Example Atlas',
        'Example River',
        'Example Forge',
        'Example Finch'
      ]}
      guildMap={{ 'Example Finch': 'EXAMPLE' }}
      onSelect={onSelect}
    />
  )
  return {
    onSelect,
    user: userEvent.setup(),
    search: screen.getByRole('combobox', { name: 'Find a player' })
  }
}
describe('Player lookup', () => {
  it('keeps typing and Escape separate from the selected player', async () => {
    const { user, search, onSelect } = picker()
    await user.type(search, 'absent')
    expect(screen.getByRole('status')).toHaveTextContent(/No players found/)
    await user.keyboard('{Enter}')
    expect(onSelect).not.toHaveBeenCalled()
    await user.keyboard('{Escape}')
    expect(search).toHaveValue('')
    expect(search).toHaveFocus()
    expect(search).toHaveAttribute('aria-expanded', 'false')
  })
  it('moves the active option with arrow keys and chooses it on Enter', async () => {
    const { user, search, onSelect } = picker()
    await user.type(search, 'example f')
    await user.keyboard('{ArrowDown}')
    const first = screen.getByRole('option', {
      name: /Example Finch/,
      selected: true
    })
    expect(search).toHaveAttribute('aria-activedescendant', first.id)
    expect(first).toHaveTextContent('EXAMPLE')
    await user.keyboard('{ArrowDown}{Enter}')
    expect(onSelect).toHaveBeenCalledExactlyOnceWith('Example Forge')
    expect(search).toHaveValue('')
    expect(search).toHaveFocus()
  })
  it('only auto-selects an unambiguous result and lets people browse without typing', async () => {
    const { user, search, onSelect } = picker()
    await user.type(search, 'example{Enter}')
    expect(onSelect).not.toHaveBeenCalled()
    await user.type(search, ' at{Enter}')
    expect(onSelect).toHaveBeenCalledExactlyOnceWith('Example Atlas')
    await user.selectOptions(
      screen.getByLabelText('Select player'),
      'Example River'
    )
    expect(onSelect).toHaveBeenLastCalledWith('Example River')
  })
})

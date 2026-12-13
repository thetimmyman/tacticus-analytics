import { beforeEach, describe, it, expect, vi } from 'vitest'
import { render, screen, within, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import BossFavorites from '@/app/components/BossFavorites'

const { read, write, update, eq, from } = vi.hoisted(() => ({
  read: vi.fn(),
  write: vi.fn(),
  update: vi.fn(),
  eq: vi.fn(),
  from: vi.fn()
}))
vi.mock('@/app/lib/db/client', () => ({ dbClient: () => ({ from }) }))
vi.mock('@/app/components/ui/BossLink', () => ({
  BossLink: ({ children }: { children: React.ReactNode }) => (
    <span>{children}</span>
  )
}))
vi.mock('@/app/components/ui/BossPortrait', () => ({
  BossPortrait: () => null
}))
const prefs = {
  main_Mortarion: 'preferred',
  side_Typhus: 'avoid',
  legacy: 'avoid'
}
const rows = [
  { boss_type: 'Mortarion', boss_name: 'Mortarion', encounter_index: 0 },
  { boss_type: 'Mortarion', boss_name: 'Typhus', encounter_index: 1 },
  { boss_type: 'Abaddon', boss_name: 'Abaddon', encounter_index: 0 }
]
beforeEach(() => {
  vi.resetAllMocks()
  read.mockResolvedValue({ data: { boss_preferences: prefs }, error: null })
  const record = { eq, single: read, select: write }
  eq.mockReturnValue(record)
  update.mockReturnValue(record)
  from.mockImplementation((table: string) =>
    table === 'boss_mapping'
      ? { select: () => ({ order: async () => ({ data: rows, error: null }) }) }
      : { select: () => record, update }
  )
})
const subject = { playerId: 'example', guildCode: 'EXAMPLE' }
function setup(local = false) {
  const user = userEvent.setup()
  const onUpdate = vi.fn()
  render(<BossFavorites {...subject} local={local} onUpdate={onUpdate} />)
  return {
    user,
    onUpdate,
    open: async () => user.click(await screen.findByText('Boss preferences'))
  }
}
const choice = (name: string, label: string) =>
  within(screen.getByRole('radiogroup', { name })).getByRole('radio', {
    name: label
  })
const save = () => screen.getByRole('button', { name: 'Save preferences' })

describe('Profile boss choices', () => {
  it('does not open a blank editor after a failed preference read', async () => {
    read.mockResolvedValueOnce({ data: null, error: { code: 'unavailable' } })
    const { user, open } = setup()
    expect(await screen.findByRole('alert')).toBeTruthy()
    expect(screen.queryByRole('radiogroup')).toBeNull()
    await user.click(screen.getByRole('button', { name: 'Try again' }))
    await open()
    expect(choice('Mortarion', 'Preferred').getAttribute('aria-checked')).toBe(
      'true'
    )
    expect(update).not.toHaveBeenCalled()
  })
  it('preserves earlier choices and waits for confirmation of exactly one current row', async () => {
    const expected = { ...prefs, main_Mortarion: 'avoid' }
    write
      .mockResolvedValueOnce({ data: [], error: null })
      .mockResolvedValueOnce({
        data: [{ boss_preferences: expected }],
        error: null
      })
    const { user, open, onUpdate } = setup()
    await open()
    expect(save().hasAttribute('disabled')).toBe(true)
    await user.click(choice('Mortarion', 'Avoid'))
    await user.click(save())
    expect(await screen.findByRole('alert')).toBeTruthy()
    expect(onUpdate).not.toHaveBeenCalled()
    expect(choice('Mortarion', 'Avoid').getAttribute('aria-checked')).toBe(
      'true'
    )
    await user.click(save())
    await waitFor(() => expect(onUpdate).toHaveBeenCalledWith(expected))
    expect(eq).toHaveBeenCalledWith('guild_code', subject.guildCode)
    expect(eq).toHaveBeenCalledWith('player_id', subject.playerId)
    expect(eq).toHaveBeenCalledWith('is_current', true)
    expect(update).toHaveBeenCalledWith({
      boss_preferences: expected,
      preferences_updated_at: expect.any(String)
    })
    expect(save().hasAttribute('disabled')).toBe(true)
  })
  it('leaves the workspace update timestamp to the local service', async () => {
    const expected = { side_Typhus: 'avoid', legacy: 'avoid' }
    write.mockResolvedValueOnce({
      data: [{ boss_preferences: expected }],
      error: null
    })
    const { user, open, onUpdate } = setup(true)
    await open()
    await user.click(choice('Mortarion', 'Neutral'))
    await user.click(save())
    await waitFor(() => expect(onUpdate).toHaveBeenCalledWith(expected))
    expect(from).toHaveBeenCalledWith('current_user_player_mapping')
    expect(update).toHaveBeenCalledWith({ boss_preferences: expected })
  })
  it('keeps edits across search and closing and can discard without a write', async () => {
    const { user, open } = setup()
    await open()
    await user.click(choice('Abaddon', 'Preferred'))
    await user.type(screen.getByRole('searchbox'), 'Typhus')
    expect(screen.getByText('Typhus')).toBeTruthy()
    expect(screen.queryByRole('radiogroup', { name: 'Abaddon' })).toBeNull()
    await open()
    await open()
    await user.clear(screen.getByRole('searchbox'))
    expect(choice('Abaddon', 'Preferred').getAttribute('aria-checked')).toBe(
      'true'
    )
    await user.click(screen.getByRole('button', { name: 'Discard changes' }))
    expect(choice('Abaddon', 'Neutral').getAttribute('aria-checked')).toBe(
      'true'
    )
    expect(write).not.toHaveBeenCalled()
  })
})

import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, within, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import TeamFormDialog from './TeamFormDialog'
import { HeroCatalog } from '@/app/lib/catalogs/heroes'
import type { TeamPayload } from './types'

const catalog = new HeroCatalog([
  ...['Alpha', 'Bravo', 'Charlie', 'Delta', 'Echo', 'Foxtrot', 'Golf'].map(
    (name) => ({
      unitId: name.toLowerCase(),
      displayName: name,
      category: 'hero' as const,
      faction: 'Example',
      traits: [],
      iconUrl: ''
    })
  ),
  {
    unitId: 'machine',
    displayName: 'Example machine',
    category: 'mow',
    faction: 'Example',
    traits: [],
    iconUrl: ''
  }
])
const onOpenChange = vi.fn()
const onSave = vi.fn<(payload: TeamPayload) => Promise<void>>()
const choices = () =>
  within(screen.getByRole('toolbar', { name: 'Hero choices' }))
const button = (name: string) => screen.getByRole('button', { name })
function start(personal = false) {
  const user = userEvent.setup()
  render(
    <TeamFormDialog
      team={null}
      initialSide="defense"
      personal={personal}
      catalog={catalog}
      onOpenChange={onOpenChange}
      onSave={onSave}
    />
  )
  return user
}
describe('TeamFormDialog', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('can select the same hero again after removing it', async () => {
    const user = start()
    const addHero = () => choices().getByRole('button', { name: 'Alpha' })
    await user.click(addHero())
    expect(addHero().getAttribute('aria-pressed')).toBe('true')
    await user.click(button('Remove Alpha'))
    expect(screen.queryByRole('button', { name: 'Remove Alpha' })).toBeNull()
    expect(addHero().getAttribute('aria-pressed')).toBe('false')
    await user.click(addHero())
    expect(button('Remove Alpha')).toBeTruthy()
  })

  it('uses the selected side, keeps machines separate and saves roles', async () => {
    const user = start()
    await user.type(screen.getByLabelText('Team name'), '  Wall  ')
    await user.type(screen.getByLabelText('Use against'), ' Heavy units ')
    await user.click(choices().getByRole('button', { name: 'Alpha' }))
    await user.selectOptions(screen.getByLabelText('Role for Alpha'), 'flex')
    await user.click(screen.getByRole('radio', { name: 'Machines' }))
    await user.click(
      within(
        screen.getByRole('toolbar', { name: 'Machine choices' })
      ).getByRole('button', { name: 'Example machine' })
    )
    await user.click(button('Save team'))
    expect(onSave).toHaveBeenCalledWith({
      name: 'Wall',
      side: 'defense',
      heroes: [
        { unitId: 'alpha', role: 'flex' },
        { unitId: 'machine', role: 'mow' }
      ],
      notes: null,
      use_against: 'Heavy units',
      priority: null
    })
    expect(onOpenChange).toHaveBeenCalledWith(false)
  })

  it('keeps additional personal heroes flexible until a core slot opens', async () => {
    const user = start(true)
    for (const name of [
      'Alpha',
      'Bravo',
      'Charlie',
      'Delta',
      'Echo',
      'Foxtrot'
    ])
      await user.click(choices().getByRole('button', { name }))
    const field = screen.getByLabelText('Role for Foxtrot') as HTMLSelectElement
    expect(field.value).toBe('flex')
    const core = () =>
      within(field).getByRole('option', { name: 'Core' }) as HTMLOptionElement
    expect(core().disabled).toBe(true)
    await user.click(button('Remove Bravo'))
    expect(core().disabled).toBe(false)
    await user.selectOptions(field, 'core')
    expect(field.value).toBe('core')
  })

  it('keeps input on failure, supports retry and asks before discarding', async () => {
    onSave.mockRejectedValueOnce(new Error('Interrupted'))
    const user = start()
    await user.type(screen.getByLabelText('Team name'), 'Wall')
    await user.click(choices().getByRole('button', { name: 'Alpha' }))
    await user.click(button('Save team'))
    expect((await screen.findByRole('alert')).textContent).toContain(
      'Interrupted'
    )
    expect(onOpenChange).not.toHaveBeenCalled()
    await user.click(button('Cancel'))
    await user.click(button('Keep editing'))
    expect((screen.getByLabelText('Team name') as HTMLInputElement).value).toBe(
      'Wall'
    )
    expect(button('Remove Alpha')).toBeTruthy()
    await user.click(button('Save team'))
    await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false))
    expect(onSave).toHaveBeenCalledTimes(2)
  })
})

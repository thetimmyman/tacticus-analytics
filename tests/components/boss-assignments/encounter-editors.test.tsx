/** @vitest-environment happy-dom */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { render, screen, within, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { RoleListInput } from '@/app/components/boss-ops/RoleListInput'
import { OpsSurface } from '@/app/(dashboard)/boss-assignments/targets/_components/OpsSurface'
import { exampleOps } from '../../../.storybook/fixtures/assignment-targets'

afterEach(() => vi.unstubAllGlobals())

function openPanel() {
  const onClose = vi.fn()
  const onSaved = vi.fn()
  const ops = exampleOps(false).byKey['Szarekh__Legendary__3__1']!
  render(
    <OpsSurface
      title="Example prime"
      isOpen
      onClose={onClose}
      onSaved={onSaved}
      canManage
      guildCode="EXAMPLE"
      ops={ops}
      seasonNumber="112"
      isCurrentSeason={false}
      currentTargetTokens={3}
      loadFailed={false}
      reusableRoles={[]}
    />
  )
  return { onClose, onSaved }
}

describe('Encounter settings', () => {
  it('keeps a role in draft until the full ID and label have been confirmed', async () => {
    const onChange = vi.fn()
    const user = userEvent.setup()
    render(
      <RoleListInput
        label="Ping roles"
        roles={[]}
        reusableRoles={[]}
        disabled={false}
        onRememberRoles={vi.fn()}
        onChange={onChange}
      />
    )
    await user.click(screen.getByRole('button', { name: 'Add role' }))
    const id = screen.getByRole('textbox', { name: 'Discord role ID' })
    await user.type(id, '123')
    await user.click(screen.getByRole('button', { name: 'Apply role' }))
    expect(screen.getByRole('alert')).toHaveTextContent('17 to 20 digits')
    await user.type(id, '1'.repeat(15))
    await user.type(
      screen.getByRole('textbox', { name: 'Label (optional)' }),
      'Example'
    )
    expect(onChange).not.toHaveBeenCalled()
    await user.click(screen.getByRole('button', { name: 'Apply role' }))
    expect(onChange).toHaveBeenCalledOnce()
    expect(onChange).toHaveBeenCalledWith([
      expect.objectContaining({ id: '123' + '1'.repeat(15), label: 'Example' })
    ])
  })
  it('does not replace another role on a duplicate and keeps a rejected draft', async () => {
    const user = userEvent.setup()
    const onChange = vi.fn().mockRejectedValue(new Error('Interrupted'))
    const onRememberRoles = vi.fn()
    render(
      <RoleListInput
        label="Ping roles"
        roles={[{ id: '1'.repeat(18), label: 'Existing' }]}
        reusableRoles={[{ id: '2'.repeat(18), label: 'Saved role' }]}
        disabled={false}
        onRememberRoles={onRememberRoles}
        onChange={onChange}
      />
    )
    await user.click(screen.getByRole('button', { name: 'Add role' }))
    const apply = screen.getByRole('button', { name: 'Apply role' })
    const field = screen.getByRole('textbox', { name: 'Discord role ID' })
    await user.type(field, '1'.repeat(18))
    await user.click(apply)
    expect(screen.getByRole('alert')).toHaveTextContent('already')
    expect(onChange).not.toHaveBeenCalled()
    await user.click(screen.getByText('Use a saved role'))
    await user.click(screen.getByRole('button', { name: /Saved role/ }))
    await user.click(apply)
    expect(screen.getByRole('alert')).toHaveTextContent(/could not be saved/)
    expect(field).toHaveValue('2'.repeat(18))
    expect(onRememberRoles).not.toHaveBeenCalled()
    expect(screen.getByText('Existing')).toBeInTheDocument()
  })
  it('closes a nested notes editor first and keeps a rejected rule out of the selected state', async () => {
    const user = userEvent.setup()
    const fetch = vi.fn(async () => new Response(null, { status: 503 }))
    vi.stubGlobal('fetch', fetch)
    const { onClose, onSaved } = openPanel()
    const sheet = within(await screen.findByRole('dialog'))
    const note = sheet.getByRole('button', { name: 'Add Ping notes' })
    await user.click(note)
    const editor = await screen.findByRole('textbox', { name: 'Ping notes' })
    await user.type(editor, 'Unsubmitted draft')
    await user.keyboard('{Escape}')
    expect(screen.getAllByRole('dialog')).toHaveLength(1)
    expect(onClose).not.toHaveBeenCalled()
    expect(note).toHaveFocus()
    expect(fetch).not.toHaveBeenCalled()
    await user.click(sheet.getByRole('button', { name: 'Threshold' }))
    await waitFor(() =>
      expect(sheet.getByRole('alert')).toHaveTextContent('Change not saved')
    )
    expect(sheet.getByRole('button', { name: 'Kill' })).toHaveAttribute(
      'aria-pressed',
      'true'
    )
    expect(onSaved).not.toHaveBeenCalled()
  })
})

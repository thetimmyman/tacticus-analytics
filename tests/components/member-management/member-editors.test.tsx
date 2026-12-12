import { describe, it, expect, vi, afterEach } from 'vitest'
import {
  act,
  render,
  fireEvent,
  screen,
  within,
  waitFor
} from '@testing-library/react'
import type { ModalWithSupabaseProps } from '@/app/(dashboard)/guild-management/members/components/modals/types'
import { BossAssignmentModal } from '@/app/(dashboard)/guild-management/members/components/modals/BossAssignmentModal'
import { BossPreferencesModal } from '@/app/(dashboard)/guild-management/members/components/modals/BossPreferencesModal'
import { InviteCodeModal } from '@/app/(dashboard)/guild-management/members/components/modals/InviteCodeModal'
import { NotesModal } from '@/app/(dashboard)/guild-management/members/components/modals/NotesModal'
import { getBossPreferences } from '@/app/(dashboard)/guild-management/members/components/member-list-shared'
import { exampleMembers } from '../../../.storybook/fixtures/guild-members'

const member = exampleMembers()[0]!
const response = { data: { success: true }, error: null }
const makeProps = (rpc = vi.fn().mockResolvedValue(response)) => ({
  member,
  onClose: vi.fn(),
  onMemberUpdate: vi.fn(),
  supabase: { rpc } as unknown as ModalWithSupabaseProps['supabase']
})
afterEach(() => {
  vi.unstubAllGlobals()
})

describe('Editing members', () => {
  it('links the note fields to their labels, preserves the player message and waits for the save before closing', async () => {
    let finish!: () => void
    const rpc = vi.fn().mockImplementation(
      () =>
        new Promise((resolve) => {
          finish = () => resolve(response)
        })
    )
    const props = makeProps(rpc)
    render(<NotesModal {...props} />)
    const field = screen.getByLabelText(/Officer notes/i)
    fireEvent.change(field, { target: { value: 'Second group' } })
    expect(screen.getByLabelText(/Player notes/i)).toHaveValue(
      member.player_notes
    )
    fireEvent.click(screen.getByRole('button', { name: /Save notes/i }))
    fireEvent.keyDown(document.body, { key: 'Escape' })
    expect(props.onClose).not.toHaveBeenCalled()
    expect(field).toBeDisabled()
    expect(rpc).toHaveBeenCalledWith('update_player_notes_admin', {
      p_player_id: member.player_id,
      p_officer_notes: 'Second group',
      p_player_notes: member.player_notes
    })
    await act(async () => finish())
    expect(props.onClose).toHaveBeenCalledTimes(1)
    expect(props.onMemberUpdate).toHaveBeenCalledTimes(1)
  })
  it('requires distinct choices when a primary boss changes to the backup', () => {
    const props = makeProps()
    const bosses = ['Magnus', 'Mortarion'].map((boss) => ({
      boss_type: boss,
      display_name: boss,
      encounter_index: 0,
      boss_name: boss
    }))
    render(
      <BossAssignmentModal
        {...props}
        member={{ ...member, secondary_boss: 'Mortarion' }}
        availableBosses={bosses}
      />
    )
    const first = screen.getByLabelText(/Primary boss/i)
    const second = screen.getByLabelText(/Secondary boss/i)
    expect(second).toHaveValue('Mortarion')
    fireEvent.change(first, { target: { value: 'Mortarion' } })
    expect(second).toHaveValue('')
    expect(screen.getByRole('status')).toHaveTextContent(/secondary/i)
  })
  it.each(['Magnus', 'main_Magnus'])(
    'respects a stored %s preference and retains other encounters',
    async (key) => {
      const boss_preferences = {
        [key]: 'preferred',
        side_Pilot: 'avoid',
        main_Mortarion: 'preferred'
      } as const
      const rpc = vi.fn().mockResolvedValue(response)
      const props = makeProps(rpc)
      const subject = { ...member, boss_preferences }
      expect(getBossPreferences(subject)).toContainEqual(
        expect.objectContaining({ boss: 'Magnus', preference: 'preferred' })
      )
      render(
        <BossPreferencesModal
          {...props}
          member={subject}
          bossDisplayNames={{ Magnus: 'Magnus', Mortarion: 'Mortarion' }}
        />
      )
      const group = within(screen.getByRole('group', { name: 'Magnus' }))
      expect(group.getByRole('button', { name: 'Preferred' })).toHaveAttribute(
        'aria-pressed',
        'true'
      )
      fireEvent.click(group.getByRole('button', { name: 'Avoid' }))
      fireEvent.click(screen.getByRole('button', { name: /Save preferences/i }))
      await waitFor(() => expect(props.onClose).toHaveBeenCalledTimes(1))
      expect(rpc).toHaveBeenCalledWith('update_player_boss_preferences_admin', {
        p_player_id: member.player_id,
        p_boss_preferences: { ...boss_preferences, [key]: 'avoid' }
      })
    }
  )
  it('shows a selectable invitation when the clipboard is unavailable', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(Response.json({ code: 'EXAMPLE' }))
    )
    vi.stubGlobal('navigator', {
      ...navigator,
      clipboard: { writeText: vi.fn().mockRejectedValue(new Error('Denied')) }
    })
    render(
      <InviteCodeModal
        member={{ ...member, user_id: null }}
        onClose={vi.fn()}
      />
    )
    fireEvent.click(screen.getByRole('button', { name: /Generate code/i }))
    const field = await screen.findByRole('textbox', { name: 'Invite link' })
    fireEvent.click(screen.getByRole('button', { name: 'Copy link' }))
    await waitFor(() => expect(field).toHaveFocus())
    expect(screen.getByText(/copy it manually/i)).toHaveAttribute(
      'role',
      'status'
    )
    expect(screen.queryByText('Copied!')).toBeNull()
  })
})

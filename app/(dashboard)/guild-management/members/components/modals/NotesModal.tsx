'use client'

import { useState, useEffect } from 'react'
import { MemberEditor } from './MemberEditor'
import type { AdminActionResult } from '@tacticus/app-core/types'
import { useToast } from '@/app/hooks/useToast'
import type { ModalWithSupabaseProps } from './types'

export function NotesModal({
  member,
  onClose,
  onMemberUpdate,
  supabase
}: ModalWithSupabaseProps) {
  const [notesForm, setNotesForm] = useState({ officer: '', player: '' })
  const [saving, setSaving] = useState(false)
  const { toast } = useToast()
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    setNotesForm({
      officer: member.officer_notes ?? '',
      player: member.player_notes ?? ''
    })
  }, [member])

  const handleSave = async () => {
    if (saving) return
    setFailed(false)
    setSaving(true)

    try {
      const { data: rpcResult, error: rpcError } = await supabase.rpc(
        'update_player_notes_admin',
        {
          p_player_id: member.player_id,
          p_officer_notes: notesForm.officer || undefined,
          p_player_notes: notesForm.player || undefined
        }
      )

      if (rpcError) throw new Error('Failed to update notes via RPC')

      const result = rpcResult as AdminActionResult | null
      if (!result?.success) {
        throw new Error(result?.error || 'Failed to update notes')
      }

      onMemberUpdate({
        player_id: member.player_id,
        officer_notes: notesForm.officer || null,
        player_notes: notesForm.player || null
      })
      toast.success('Notes saved')
      onClose()
    } catch {
      setFailed(true)
    } finally {
      setSaving(false)
    }
  }

  return (
    <MemberEditor
      member={member}
      onClose={onClose}
      onSave={handleSave}
      busy={saving}
      failed={failed}
      title="Edit Notes"
      saveLabel="Save notes"
      disabled={
        notesForm.officer === (member.officer_notes ?? '') &&
        notesForm.player === (member.player_notes ?? '')
      }
    >
      <label className="block font-medium">
        Officer notes{' '}
        <span className="font-normal text-secondary-wh40k">
          · Leadership only
        </span>
        <textarea
          value={notesForm.officer}
          disabled={saving}
          rows={3}
          onChange={(e) =>
            setNotesForm({ ...notesForm, officer: e.target.value })
          }
          className="input-wh40k mt-1 block w-full"
          placeholder="Add context for your officers"
        />
      </label>
      <label className="block font-medium">
        Player notes{' '}
        <span className="font-normal text-secondary-wh40k">
          · Visible to this member
        </span>
        <textarea
          value={notesForm.player}
          disabled={saving}
          rows={3}
          onChange={(e) =>
            setNotesForm({ ...notesForm, player: e.target.value })
          }
          className="input-wh40k mt-1 block w-full"
          placeholder="Leave a message or reminder"
        />
      </label>
    </MemberEditor>
  )
}

'use client'

import { useState, useEffect } from 'react'
import { MemberEditor } from './MemberEditor'
import type { AdminActionResult } from '@tacticus/app-core/types'
import { useToast } from '@/app/hooks/useToast'
import type { BossAssignmentModalProps } from './types'

export function BossAssignmentModal({
  member,
  onClose,
  onMemberUpdate,
  supabase,
  availableBosses
}: BossAssignmentModalProps) {
  const [primaryBoss, setPrimaryBoss] = useState('')
  const [secondaryBoss, setSecondaryBoss] = useState('')
  const [assignmentNotes, setAssignmentNotes] = useState('')
  const [saving, setSaving] = useState(false)
  const { toast } = useToast()
  const [failed, setFailed] = useState(false)
  const [moved, setMoved] = useState(false)

  useEffect(() => {
    setPrimaryBoss(member.primary_boss ?? '')
    setSecondaryBoss(member.secondary_boss ?? '')
    setAssignmentNotes(member.assignment_notes ?? '')
  }, [member])

  const handleSave = async () => {
    if (saving) return
    setFailed(false)
    setSaving(true)

    try {
      const { data: rpcResult, error: rpcError } = await supabase.rpc(
        'update_player_boss_assignments_admin',
        {
          p_player_id: member.player_id,
          p_primary_boss: primaryBoss || undefined,
          p_secondary_boss: secondaryBoss || undefined,
          p_assignment_notes: assignmentNotes || undefined
        }
      )

      if (rpcError) throw new Error('Failed to update boss assignments via RPC')

      const result = rpcResult as AdminActionResult | null
      if (!result?.success) {
        throw new Error(result?.error || 'Failed to update boss assignments')
      }

      onMemberUpdate({
        player_id: member.player_id,
        primary_boss: primaryBoss || null,
        secondary_boss: secondaryBoss || null,
        assignment_notes: assignmentNotes || null
      })
      toast.success('Boss assignment saved')
      onClose()
    } catch {
      setFailed(true)
    } finally {
      setSaving(false)
    }
  }

  const options = (current: string, secondary = false) => {
    const existing =
      current && !availableBosses.some((b) => b.boss_type === current)
    return (
      <>
        <option value="">Unassigned</option>
        {existing && <option value={current}>{current} (saved)</option>}
        {availableBosses.map((b) => (
          <option
            key={b.boss_type}
            value={b.boss_type}
            disabled={secondary && b.boss_type === primaryBoss}
          >
            {b.display_name}
          </option>
        ))}
      </>
    )
  }
  return (
    <MemberEditor
      member={member}
      onClose={onClose}
      onSave={handleSave}
      busy={saving}
      failed={failed}
      title="Boss Assignments"
      saveLabel="Save assignments"
      disabled={
        availableBosses.length === 0 ||
        (!!primaryBoss && secondaryBoss === primaryBoss) ||
        (primaryBoss === (member.primary_boss ?? '') &&
          secondaryBoss === (member.secondary_boss ?? '') &&
          assignmentNotes === (member.assignment_notes ?? ''))
      }
    >
      {availableBosses.length === 0 && (
        <p role="status">
          No boss choices available. You can review the saved assignments here.
        </p>
      )}
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block min-w-0 font-medium">
          Primary boss · 2 tokens
          <select
            value={primaryBoss}
            disabled={!availableBosses.length}
            className="input-wh40k mt-1 block w-full"
            onChange={(event) => {
              const value = event.target.value
              const conflict = !!value && value === secondaryBoss
              setMoved(conflict)
              if (conflict) setSecondaryBoss('')
              setPrimaryBoss(value)
            }}
          >
            {options(primaryBoss)}
          </select>
        </label>
        <label className="block min-w-0 font-medium">
          Secondary boss · 1 token
          <select
            value={secondaryBoss}
            disabled={!availableBosses.length}
            className="input-wh40k mt-1 block w-full"
            onChange={(e) => {
              setMoved(false)
              setSecondaryBoss(e.target.value)
            }}
          >
            {options(secondaryBoss, true)}
          </select>
        </label>
      </div>
      {moved && (
        <p role="status">
          That boss moved to primary. Choose another secondary boss or leave it
          unassigned.
        </p>
      )}
      <label className="block font-medium">
        Assignment notes{' '}
        <span className="font-normal text-secondary-wh40k">· Optional</span>
        <textarea
          value={assignmentNotes}
          rows={3}
          onChange={(e) => setAssignmentNotes(e.target.value)}
          className="input-wh40k mt-1 block w-full"
          placeholder="Add a timing or target reminder"
        />
      </label>
    </MemberEditor>
  )
}

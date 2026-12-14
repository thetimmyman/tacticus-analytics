'use client'

import { useState, useEffect } from 'react'
import { MemberEditor } from './MemberEditor'
import type { AdminActionResult } from '@tacticus/app-core/types'
import { useToast } from '@/app/hooks/useToast'
import type { MetaTeamsModalProps } from './types'

export function MetaTeamsModal({
  member,
  onClose,
  onMemberUpdate,
  supabase,
  metaTeams,
  metaTeamsLoading
}: MetaTeamsModalProps) {
  const [draft, setDraft] = useState({
    primary: '',
    secondary: '',
    tertiary: ''
  })
  const [saving, setSaving] = useState(false)
  const { toast } = useToast()
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    setDraft({
      primary: member.primary_team ?? '',
      secondary: member.secondary_team ?? '',
      tertiary: member.tertiary_team ?? ''
    })
  }, [member])

  const handleSave = async () => {
    if (saving) return
    setFailed(false)
    setSaving(true)

    try {
      const { data: rpcResult, error: rpcError } = await supabase.rpc(
        'update_player_meta_teams_admin',
        {
          p_player_id: member.player_id,
          p_primary_team: draft.primary || undefined,
          p_secondary_team: draft.secondary || undefined,
          p_tertiary_team: draft.tertiary || undefined
        }
      )

      if (rpcError)
        throw new Error('Failed to update meta team preferences via RPC')

      const result = rpcResult as AdminActionResult | null
      if (!result?.success) {
        throw new Error(
          result?.error || 'Failed to update meta team preferences'
        )
      }

      onMemberUpdate({
        player_id: member.player_id,
        primary_team: draft.primary || null,
        secondary_team: draft.secondary || null,
        tertiary_team: draft.tertiary || null
      })
      toast.success('Meta team preferences saved')
      onClose()
    } catch {
      setFailed(true)
    } finally {
      setSaving(false)
    }
  }

  const slots = ['primary', 'secondary', 'tertiary'] as const
  const changed = slots.some(
    (slot) => draft[slot] !== (member[`${slot}_team`] ?? '')
  )
  return (
    <MemberEditor
      member={member}
      onClose={onClose}
      onSave={handleSave}
      busy={saving}
      failed={failed}
      title="Meta Team Preferences"
      saveLabel="Save teams"
      disabled={!changed || metaTeamsLoading || !metaTeams.length}
    >
      {metaTeamsLoading ? (
        <p role="status">Loading meta teams…</p>
      ) : (
        <>
          {!metaTeams.length && (
            <p role="status">
              No teams available. Your saved preferences are shown below.
            </p>
          )}
          {slots.map((slot) => (
            <label key={slot} className="block font-medium capitalize">
              {slot} team
              <select
                value={draft[slot]}
                className="input-wh40k mt-1 block w-full normal-case"
                disabled={!metaTeams.length}
                onChange={(e) => setDraft({ ...draft, [slot]: e.target.value })}
              >
                <option value="">No preference</option>
                {draft[slot] &&
                  !metaTeams.some((team) => team.team_name === draft[slot]) && (
                    <option value={draft[slot]}>{draft[slot]} (saved)</option>
                  )}
                {metaTeams.map((team) => (
                  <option key={team.team_name} value={team.team_name}>
                    {team.display_name || team.team_name}
                  </option>
                ))}
              </select>
            </label>
          ))}
        </>
      )}
    </MemberEditor>
  )
}

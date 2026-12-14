'use client'

import { useState, useEffect } from 'react'
import { Input } from '@tacticus/ui-kit'
import { MemberEditor } from './MemberEditor'
import type { AdminActionResult } from '@tacticus/app-core/types'
import { useToast } from '@/app/hooks/useToast'
import type { ModalWithSupabaseProps } from './types'

export function DiscordHandleModal({
  member,
  onClose,
  onMemberUpdate,
  supabase
}: ModalWithSupabaseProps) {
  const [discordHandle, setDiscordHandle] = useState('')
  const [saving, setSaving] = useState(false)
  const { toast } = useToast()
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    setDiscordHandle(member.discord_username ?? '')
  }, [member])

  const handleSave = async () => {
    if (saving) return
    setFailed(false)
    setSaving(true)

    try {
      const { data: rpcResult, error: rpcError } = await supabase.rpc(
        'update_player_discord_admin',
        {
          p_player_id: member.player_id,
          p_discord_username: discordHandle.trim() || ''
        }
      )

      if (rpcError) throw new Error('Failed to update discord username via RPC')

      const result = rpcResult as AdminActionResult | null
      if (!result?.success) {
        throw new Error(result?.error || 'Failed to update discord username')
      }

      onMemberUpdate({
        player_id: member.player_id,
        discord_username: discordHandle.trim() || null
      })
      toast.success('Discord handle saved')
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
      title="Set Discord Handle"
      saveLabel="Save handle"
      disabled={discordHandle.trim() === (member.discord_username ?? '')}
    >
      <label className="block font-medium">
        Discord username
        <Input
          className="mt-1 w-full"
          value={discordHandle}
          onChange={(e) => setDiscordHandle(e.target.value)}
          autoCapitalize="none"
          autoComplete="off"
          spellCheck={false}
          placeholder="username"
        />
      </label>
      <p className="text-secondary-wh40k">
        Use the member’s Discord username so officers can coordinate with them.
      </p>
    </MemberEditor>
  )
}

'use client'

import { useState } from 'react'
import { MemberEditor } from './MemberEditor'
import { ValidatedApiKeyInput } from '@/app/components/validation/ValidatedApiKeyInput'
import { TACTICUS_API } from '@tacticus/app-core/app-config'
import { useToast } from '@/app/hooks/useToast'
import type { BaseModalProps } from './types'

const TACTICUS_SITE = `${TACTICUS_API.ORIGIN}/`

type ApiKeyModalProps = Omit<BaseModalProps, 'onMemberUpdate'> &
  Partial<Pick<BaseModalProps, 'onMemberUpdate'>>

export function ApiKeyModal({
  member,
  onClose,
  onMemberUpdate
}: ApiKeyModalProps) {
  const [apiKeyValue, setApiKeyValue] = useState('')
  const [apiKeyValidated, setApiKeyValidated] = useState(false)
  const [saving, setSaving] = useState(false)
  const { toast } = useToast()
  const [failed, setFailed] = useState(false)

  const handleSave = async () => {
    if (!apiKeyValue.trim() || !apiKeyValidated) return
    if (saving) return
    setFailed(false)
    setSaving(true)

    try {
      const response = await fetch('/api/admin/player-api-key', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          playerId: member.player_id,
          apiKey: apiKeyValue.trim()
        })
      })

      const payload = await response.json()
      if (!response.ok || !payload?.success) {
        throw new Error(payload?.error || 'Failed to save API key')
      }

      onMemberUpdate?.({
        player_id: member.player_id,
        hasApiKey: true,
        api_key_is_valid: true
      })
      toast.success('API key saved successfully')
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
      title={member.hasApiKey ? 'Replace Player API Key' : 'Add Player API Key'}
      saveLabel="Save key"
      disabled={!apiKeyValidated}
    >
      <p className="text-secondary-wh40k">
        Use this player’s key with Player read access. Keep your own key
        private.
      </p>
      <ValidatedApiKeyInput
        label="Player API key"
        value={apiKeyValue}
        disabled={saving}
        onChange={(value) => {
          setApiKeyValue(value)
          setApiKeyValidated(false)
        }}
        onValidationChange={(isValid) => setApiKeyValidated(isValid)}
        showInstructions={false}
        validationScope="player"
        placeholder="Paste the player’s key"
      />
      <details>
        <summary className="min-h-11 cursor-pointer py-3 text-sm font-semibold">
          Where can the player find a key?
        </summary>
        <p className="text-sm text-secondary-wh40k">
          They can choose “Create New API Key” at{' '}
          <a
            href={TACTICUS_SITE}
            target="_blank"
            rel="noopener noreferrer"
            className="text-primary-wh40k! underline"
          >
            Tacticus
          </a>{' '}
          and grant read access to Player.
        </p>
      </details>
    </MemberEditor>
  )
}

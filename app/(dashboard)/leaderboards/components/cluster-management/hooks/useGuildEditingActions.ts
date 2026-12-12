'use client'

import { useRef, useState } from 'react'
import type { Database } from '@tacticus/app-core/types'

import { dbClient } from '@/app/lib/db/client'
import { formatGuildDisplayLabel } from '@/app/lib/format/guild'
import { createComponentLogger } from '@/app/lib/logging/client'
import { validateGuildDisplayName } from '@/app/lib/validation/guild-display-name'
import type { Guild } from '../types'
import { DISABLE_GUILD_CONFIRM_PHRASE } from '../components/DeleteConfirmDialog'
import { extractErrorMessage } from './useClusterData'

const logger = createComponentLogger(
  'leaderboards.cluster-management.useGuildEditingActions'
)
type GuildConfigUpdate = Database['public']['Tables']['guild_config']['Update']

interface ToastApi {
  success: (title: string, description?: string) => void
  error: (title: string, description?: string) => void
  warning: (title: string, description?: string) => void
}

interface Options {
  guilds: Guild[]
  currentUserDisplayName: string | null
  setGuilds: React.Dispatch<React.SetStateAction<Guild[]>>
  fetchGuilds: () => Promise<void>
  toast: ToastApi
}

function getGuildApiKeyStatus(guild: Guild) {
  if (!guild.has_api_key) {
    return { text: 'No check', color: 'text-secondary-wh40k' }
  }
  if (guild.guild_code === 'TEST') {
    return { text: 'Test Key', color: 'text-primary-wh40k' }
  }
  if (guild.api_key_is_valid === true) {
    return { text: 'Valid', color: 'text-primary-wh40k' }
  }
  if (guild.api_key_is_valid === false) {
    return { text: 'Invalid', color: 'text-primary-wh40k' }
  }
  return { text: 'Unverified', color: 'text-secondary-wh40k' }
}

export function useGuildEditingActions({
  guilds,
  currentUserDisplayName,
  setGuilds,
  fetchGuilds,
  toast
}: Options) {
  const supabase = dbClient()
  const [editingGuild, setEditingGuild] = useState<string | null>(null)
  const [editedGuild, setEditedGuild] = useState<Guild | null>(null)
  const [validatingKey, setValidatingKey] = useState<string | null>(null)
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false)
  const [guildToDelete, setGuildToDelete] = useState<string | null>(null)
  const [deleteConfirmText, setDeleteConfirmText] = useState('')

  const [editError, setEditError] = useState<string | null>(null)
  const [validationMessage, setValidationMessage] = useState<string | null>(
    null
  )
  const [disableError, setDisableError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [disabling, setDisabling] = useState(false)
  const writing = useRef(false)
  const handleEdit = (guild: Guild) => {
    setEditError(null)
    setValidationMessage(null)
    setEditingGuild(guild.guild_code)
    setEditedGuild({ ...guild })
  }
  const handleCancelEdit = () => {
    if (writing.current) return
    setEditingGuild(null)
    setEditedGuild(null)
  }

  const validateApiKey = async (guildCode: string) => {
    const guild = guilds.find((candidate) => candidate.guild_code === guildCode)
    if (!guild?.has_api_key) {
      toast.warning('No API key to validate')
      return
    }
    if (writing.current) return
    writing.current = true
    setValidationMessage(null)
    setValidatingKey(guildCode)
    try {
      const response = await fetch('/api/validate-api-key', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ guildCode })
      })
      if (!response.ok) {
        logger.error(
          { status: response.status },
          'API key validation request failed'
        )
        setValidationMessage('Couldn’t check the saved key. Try again.')
        toast.error(`Validation request failed: ${response.status}`)
        return
      }

      const result = await response.json()
      if (typeof result?.valid !== 'boolean')
        throw new Error('Incomplete validation result')
      const validatedAt = new Date().toISOString()
      const isValid = result.valid === true
      const update: GuildConfigUpdate = {
        api_key_is_valid: isValid,
        api_key_last_validated: validatedAt
      }
      const { data: checked, error } = await supabase
        .from('guild_config')
        .update(update)
        .eq('guild_code', guildCode)
        .select('guild_code')
      const saved = !error && !!checked?.length
      setValidationMessage(
        (isValid ? 'The saved key is valid.' : 'The saved key is invalid.') +
          (saved ? '' : ' This result could not be saved.')
      )
      if (!saved) {
        setGuilds((current) =>
          current.map((entry) =>
            entry.guild_code === guildCode
              ? {
                  ...entry,
                  api_key_is_valid: isValid,
                  api_key_last_validated: validatedAt
                }
              : entry
          )
        )
      } else {
        await fetchGuilds()
      }

      if (isValid) {
        toast.success(
          'API key is valid and working!',
          !saved
            ? 'Note: Database update failed due to permissions, but the key is working'
            : undefined
        )
      } else {
        toast.error('The saved key is invalid.')
      }
    } catch (error) {
      setValidationMessage('Couldn’t check the saved key. Try again.')
      logger.error({ err: error }, 'Error validating API key:')
      toast.error(`Failed to validate API key: ${extractErrorMessage(error)}`)
    } finally {
      writing.current = false
      setValidatingKey(null)
    }
  }

  const handleSaveEdit = async (confirmation = '') => {
    if (!editedGuild || writing.current) return
    setEditError(null)
    // Only a changed name is validated, so legacy names don't block other edits.
    const original = guilds.find(
      (candidate) => candidate.guild_code === editedGuild.guild_code
    )
    if (!original) {
      setEditError(
        'This guild is no longer in the directory. Refresh before editing.'
      )
      return
    }
    if (
      original.enabled &&
      !editedGuild.enabled &&
      confirmation !== DISABLE_GUILD_CONFIRM_PHRASE
    ) {
      setEditError('Type the confirmation phrase exactly to disable syncing.')
      return
    }
    let displayName = original?.display_name ?? null
    const nameChanged =
      (editedGuild.display_name ?? '') !== (original?.display_name ?? '')
    if (nameChanged) {
      const check = validateGuildDisplayName(editedGuild.display_name)
      if (!check.ok) {
        setEditError(check.error)
        toast.error(check.error)
        return
      }
      displayName = check.value
    }
    let keySaved = false
    writing.current = true
    setSaving(true)
    try {
      const apiKeyChanged = Boolean(editedGuild.api_key?.trim())
      if (apiKeyChanged && editedGuild.api_key) {
        const response = await fetch('/api/guild/update-api-key', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            guild_code: editedGuild.guild_code,
            api_key: editedGuild.api_key.trim(),
            api_owner: editedGuild.API_Owner || currentUserDisplayName
          })
        })
        const body = await response.json().catch(() => null)
        if (!response.ok || body?.success !== true)
          throw new Error(
            'Couldn’t update the API key. Check the key and your guild permissions.'
          )
        keySaved = true
        setEditedGuild({ ...editedGuild, api_key: '' })
      }

      const update: GuildConfigUpdate = {
        enabled: editedGuild.enabled,
        token_offender_threshold: editedGuild.token_offender_threshold,
        token_abuser_threshold: editedGuild.token_abuser_threshold
      }
      if (
        !apiKeyChanged &&
        editedGuild.API_Owner !== undefined &&
        editedGuild.API_Owner !== original.API_Owner
      ) {
        update.API_Owner = editedGuild.API_Owner
      }
      if (nameChanged && displayName) update.display_name = displayName
      // RLS (guild_config_update_by_role) filters rows the caller may not edit
      // without an error, so an empty result means nothing was saved.
      const { data: updatedRows, error } = await supabase
        .from('guild_config')
        .update(update)
        .eq('guild_code', editedGuild.guild_code)
        .select('guild_code')
      if (error) throw error
      if (!updatedRows || updatedRows.length === 0) {
        throw new Error(
          'No changes saved: only a leader or officer of this guild has permission to edit it'
        )
      }

      toast.success(
        `${formatGuildDisplayLabel(
          {
            display_name: displayName,
            guild_code: editedGuild.guild_code
          },
          editedGuild.guild_code
        )} updated successfully!`
      )
      setEditedGuild(null)
      setEditingGuild(null)
      await fetchGuilds()
    } catch (error) {
      const message = keySaved
        ? 'The API key was saved. Other guild settings could not be saved. Review permissions and retry those settings.'
        : error instanceof Error && error.message.includes('permission')
          ? error.message
          : 'Couldn’t save guild settings. Check your permissions and try again.'
      setEditError(message)
      toast.error(message)
      if (keySaved) await fetchGuilds()
    } finally {
      writing.current = false
      setSaving(false)
    }
  }

  const handleDelete = (guildCode: string) => {
    setDisableError(null)
    setGuildToDelete(guildCode)
    setDeleteConfirmOpen(true)
    setDeleteConfirmText('')
  }

  const handleDeleteConfirmed = async () => {
    if (!guildToDelete || writing.current) return
    if (deleteConfirmText !== DISABLE_GUILD_CONFIRM_PHRASE) {
      toast.warning('Confirmation text did not match. Nothing was disabled.')
      return
    }

    const guildCode = guildToDelete
    const target = guilds.find((g) => g.guild_code === guildCode)
    setDisableError(null)
    writing.current = true
    setDisabling(true)
    try {
      const { data, error } = await supabase
        .from('guild_config')
        .update({ enabled: false } satisfies GuildConfigUpdate)
        .eq('guild_code', guildCode)
        .select('guild_code')
      if (error || !data?.length) {
        setDisableError(
          'Couldn’t confirm this change. Check your guild permissions and try again.'
        )
        return
      }
      setDeleteConfirmOpen(false)
      setGuildToDelete(null)
      setDeleteConfirmText('')
      toast.success(
        'Disabled syncing for ' + formatGuildDisplayLabel(target, guildCode)
      )
      await fetchGuilds()
    } catch {
      setDisableError(
        'Couldn’t confirm this change. Refresh the directory before retrying.'
      )
    } finally {
      writing.current = false
      setDisabling(false)
    }
  }

  return {
    saving,
    disabling,
    editError,
    validationMessage,
    disableError,
    editingGuild,
    setEditingGuild,
    editedGuild,
    setEditedGuild,
    validatingKey,
    deleteConfirmOpen,
    setDeleteConfirmOpen,
    guildToDelete,
    setGuildToDelete,
    deleteConfirmText,
    setDeleteConfirmText,
    handleEdit,
    handleCancelEdit,
    handleSaveEdit,
    handleDelete,
    handleDeleteConfirmed,
    validateApiKey,
    getApiKeyStatus: getGuildApiKeyStatus
  }
}

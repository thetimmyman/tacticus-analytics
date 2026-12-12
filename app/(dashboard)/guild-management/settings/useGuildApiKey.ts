import {
  useCallback,
  useRef,
  useState,
  type Dispatch,
  type SetStateAction
} from 'react'
import type { GuildSettingsRecord } from '@/app/lib/services/guild-settings-service'
import { useToast } from '@/app/hooks/useToast'
import type { SummaryDetail } from './IntegrationSettingsPanel'

export type ApiKeyValidationStatus = 'valid' | 'invalid' | 'checking' | null
interface Options {
  config: GuildSettingsRecord
  setConfig: Dispatch<SetStateAction<GuildSettingsRecord>>
  currentUserDisplayName: string | null
  formatDateTime: (date: Date, fallback?: string) => string
}

export function useGuildApiKey({
  config,
  setConfig,
  currentUserDisplayName,
  formatDateTime
}: Options) {
  const { toast } = useToast()
  const [apiKey, change] = useState('')
  const [showApiKey, show] = useState(false)
  const [status, setStatus] = useState<ApiKeyValidationStatus>(null)
  const [savingKey, setSaving] = useState(false)
  const [message, notify] = useState<string | null>(null)
  const revision = useRef(0)
  const hasStoredApiKey = config.hasEncryptedApiKey
  const checked = config.api_key_last_validated
    ? new Date(config.api_key_last_validated)
    : null
  const apiKeyLastValidatedLabel =
    checked && Number.isFinite(checked.getTime())
      ? formatDateTime(checked, 'Recorded')
      : 'Not recorded'
  const apiKeySummary: SummaryDetail = !hasStoredApiKey
    ? {
        status: 'Not set',
        helper: 'Add a guild key to enable sync.',
        tone: 'muted'
      }
    : config.api_key_is_valid === true
      ? { status: 'Connected', helper: 'Last check passed.', tone: 'success' }
      : config.api_key_is_valid === false
        ? {
            status: 'Check failed',
            helper: 'Replace the key to restore sync.',
            tone: 'warning'
          }
        : {
            status: 'Unchecked',
            helper: 'Key stored. No validation result yet.',
            tone: 'muted'
          }

  const setApiKey = useCallback((value: string) => {
    revision.current += 1
    change(value)
    if (!value) show(false)
    setStatus(null)
    notify(null)
  }, [])

  // The test is a preview of this draft. Only the update endpoint persists a key
  // and the matching validation result, owner and timestamp.
  const handleValidateApiKey = async () => {
    if (!apiKey.trim() || status === 'checking' || savingKey) return
    const version = revision.current
    setStatus('checking')
    notify('Checking the draft key…')
    try {
      const response = await fetch('/api/guild/test-api-key', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ api_key: apiKey.trim() })
      })
      const data = await response.json()
      if (version !== revision.current) return
      if (response.ok && data?.success === true) {
        setStatus('valid')
        notify('Checks passed. Save the key to connect it.')
      } else {
        setStatus('invalid')
        notify(
          'Check failed. Verify the key and its guild and raid permissions, then try again.'
        )
      }
    } catch {
      if (version !== revision.current) return
      setStatus('invalid')
      notify('Couldn’t run the check. Try again.')
    }
  }

  const saveKey = async () => {
    if (!apiKey.trim() || status !== 'valid' || savingKey) return
    setSaving(true)
    notify(null)
    try {
      const response = await fetch('/api/guild/update-api-key', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          guild_code: config.guild_code,
          api_key: apiKey.trim()
        })
      })
      const data = await response.json()
      if (!response.ok || data?.success !== true) {
        notify(
          'Couldn’t save this key. Check that it belongs to this guild and try again.'
        )
        return
      }
      setConfig((prev) => ({
        ...prev,
        hasEncryptedApiKey: true,
        API_Owner: currentUserDisplayName || prev.API_Owner,
        api_key_is_valid: true,
        api_key_last_validated:
          typeof data.timestamp === 'string' ? data.timestamp : null
      }))
      setApiKey('')
      toast.success(
        'Guild key saved',
        data.details?.syncTriggered
          ? 'Guild sync started.'
          : 'The new key is connected.'
      )
    } catch {
      notify(
        'Couldn’t confirm the save. Check your connection before trying again.'
      )
    } finally {
      setSaving(false)
    }
  }
  return {
    apiKey,
    setApiKey,
    showApiKey,
    toggleApiKeyVisibility: () => show((v) => !v),
    hideApiKey: () => show(false),
    savingKey,
    saveKey,
    validatingApiKey: status === 'checking',
    validationStatus: status,
    validationMessage: message,
    hasStoredApiKey,
    apiKeySummary,
    apiKeyLastValidatedLabel,
    apiKeyLastUpdatedBy: config.API_Owner || 'Not recorded',
    handleValidateApiKey
  }
}

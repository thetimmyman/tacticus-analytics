'use client'

import { useCallback, useState, useRef, useEffect } from 'react'

import { extractErrorMessage, getErrorMessage } from './error-helpers'
import { createEmptyStatus, logger } from './parse'
import type { SaveStatusType, StatusState } from './types'

interface ToastApi {
  success: (title: string, description?: string) => void
  error: (title: string, description?: string) => void
  warning: (title: string, description?: string) => void
}

interface UsePlayerApiKeyManagementOptions {
  toast: ToastApi
  refreshAvailability: () => Promise<void>
  clearAvailabilityError: () => void
}

async function readJsonRecord(response: Response, invalidCode: string) {
  const contentType = response.headers.get('content-type')
  if (!contentType?.includes('application/json')) {
    logger.error({ status: response.status }, 'Non-JSON response')
    return { error: 'Server returned invalid response', code: invalidCode }
  }

  try {
    return (await response.json()) as Record<string, unknown>
  } catch (error) {
    logger.error({ err: error }, 'Failed to parse JSON response:')
    return { error: 'Invalid response from server', code: invalidCode }
  }
}

export function usePlayerApiKeyManagement({
  toast,
  refreshAvailability,
  clearAvailabilityError
}: UsePlayerApiKeyManagementOptions) {
  const [apiKey, setApiKey] = useState('')
  const [savingKey, setSavingKey] = useState(false)
  const [hasApiKey, setHasApiKey] = useState(false)
  // False once Tacticus has rejected the stored key repeatedly.
  const [apiKeyValid, setApiKeyValid] = useState(true)
  const [autoRefresh, setAutoRefresh] = useState(false)
  const [deletingKey, setDeletingKey] = useState(false)
  const [saveStatus, setSaveStatus] =
    useState<StatusState<SaveStatusType>>(createEmptyStatus<SaveStatusType>())
  const [lastSuccessfulSync, setLastSuccessfulSync] = useState<Date | null>(
    null
  )

  const resetTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const current = useRef(0)
  useEffect(
    () => () => {
      current.current++
      if (resetTimer.current !== null) clearTimeout(resetTimer.current)
    },
    []
  )
  const changeRequest = useCallback(() => {
    current.current++
    if (resetTimer.current !== null) clearTimeout(resetTimer.current)
    setSaveStatus(createEmptyStatus())
  }, [])
  const clearStatusLater = (delay: number) => {
    resetTimer.current = setTimeout(
      () => setSaveStatus(createEmptyStatus()),
      delay
    )
  }

  const saveApiKey = useCallback(async () => {
    if (!apiKey.trim()) {
      setSaveStatus({ type: 'error', message: 'Please enter an API key' })
      toast.warning('Missing API Key', 'Please enter an API key')
      clearStatusLater(3000)
      return
    }

    changeRequest()
    setSavingKey(true)
    setSaveStatus({ type: 'info', message: 'Validating API key...' })
    try {
      const response = await fetch('/api/player-api-key', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ apiKey: apiKey.trim() })
      })
      const data = await readJsonRecord(response, 'INVALID_RESPONSE')

      if (!response.ok) {
        const errorMessage = extractErrorMessage(
          data,
          'Failed to save API key'
        ).replaceAll(apiKey.trim(), '••••')
        const errorCode = data.code ? ` (${data.code})` : ''
        if (data.code === 'NO_PLAYER_PROFILE') {
          const message =
            'Please complete your player profile setup first. Go to Profile → Edit Profile to link your Tacticus account.'
          setSaveStatus({ type: 'error', message })
          toast.error('Profile Setup Required', message)
        } else {
          const message = `${errorMessage}${errorCode}`
          setSaveStatus({ type: 'error', message })
          toast.error('API Key Error', message)
        }
        logger.error({ status: response.status }, 'API key save failed')
        clearStatusLater(10000)
        return
      }

      setApiKey('')
      setHasApiKey(true)
      setApiKeyValid(true)
      const successMessage = `API key saved for ${data.playerName || 'player'}! Fetching live data...`
      setSaveStatus({ type: 'success', message: successMessage })
      toast.success('API Key Saved', successMessage)

      try {
        const syncResponse = await fetch('/api/player-api-key/sync', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' }
        })
        const syncData = await readJsonRecord(
          syncResponse,
          'INVALID_SYNC_RESPONSE'
        )

        if (syncResponse.ok) {
          setSaveStatus({
            type: 'success',
            message: `Live data connected! ${syncData.message || 'Your token and bomb status is now synced.'}`
          })
          setLastSuccessfulSync(new Date())
          await refreshAvailability()
        } else if (syncData.code === 'NO_PROFILE') {
          setSaveStatus({
            type: 'error',
            message: 'Key saved. Connect a player profile before syncing.'
          })
        } else if (syncData.code === 'DB_ERROR') {
          setSaveStatus({
            type: 'error',
            message: 'Key saved. Could not update your balance. Retry sync.'
          })
        } else {
          setSaveStatus({
            type: 'error',
            message: 'Key saved. Sync failed. Try syncing again.'
          })
        }
      } catch (error) {
        logger.error({ err: error }, 'Sync error:')
        setSaveStatus({
          type: 'error',
          message: 'Key saved. Your balance could not be refreshed.'
        })
      }
      clearStatusLater(7000)
    } catch (error) {
      logger.error({ err: error }, 'Error saving API key:')
      setSaveStatus({
        type: 'error',
        message: 'Network error - please check your connection and try again'
      })
      clearStatusLater(10000)
    } finally {
      setSavingKey(false)
    }
  }, [apiKey, refreshAvailability, toast, changeRequest])

  const checkApiKey = useCallback(async () => {
    const id = ++current.current
    try {
      const response = await fetch('/api/player-api-key')
      if (!response.ok) return
      const data = (await response.json()) as {
        hasApiKey?: boolean
        isValid?: boolean
      }
      if (current.current !== id) return
      const nextHasApiKey = data.hasApiKey === true
      const nextApiKeyValid = data.isValid !== false
      setHasApiKey(nextHasApiKey)
      setApiKeyValid(nextApiKeyValid)
      // Auto-enable only on initial load, and never for a rejected key.
      setAutoRefresh(nextHasApiKey && nextApiKeyValid)
    } catch (error) {
      logger.error({ err: error }, 'Failed to check API key status:')
    }
  }, [])

  const deleteApiKey = useCallback(async () => {
    // The dialog confirms removal separately from editing a key.
    changeRequest()
    setDeletingKey(true)
    clearAvailabilityError()
    try {
      const response = await fetch('/api/player-api-key', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' }
      })
      const data = await response.json()
      if (response.ok) {
        setSaveStatus({
          type: 'success',
          message: 'API key deleted successfully'
        })
        setHasApiKey(false)
        setApiKey('')
        setLastSuccessfulSync(null)
        setAutoRefresh(false)
        clearStatusLater(3000)
      } else {
        setSaveStatus({
          type: 'error',
          message: `Failed to delete API key: ${getErrorMessage(data, 'Unknown error')}`
        })
      }
    } catch (error) {
      logger.error({ err: error }, 'Delete error:')
      setSaveStatus({ type: 'error', message: 'Failed to delete API key' })
    } finally {
      setDeletingKey(false)
    }
  }, [clearAvailabilityError, changeRequest])

  return {
    apiKey,
    setApiKey,
    savingKey,
    hasApiKey,
    apiKeyValid,
    autoRefresh,
    setAutoRefresh,
    deletingKey,
    saveStatus,
    lastSuccessfulSync,
    saveApiKey,
    checkApiKey,
    deleteApiKey
  }
}

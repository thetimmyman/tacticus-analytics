'use client'

import { useState, useEffect, useCallback, useRef } from 'react'
import { Button } from '@tacticus/ui-kit'
import { Input } from '@tacticus/ui-kit'
import { useToast } from '@/app/hooks/useToast'
import { extractErrorMessage } from '@/app/lib/utils/error-message'
import { ArrowRight, CheckCircle } from 'lucide-react'
import { createComponentLogger } from '@/app/lib/logging/client'
import {
  GUILD_DISPLAY_NAME_MAX_LENGTH,
  validateGuildDisplayName
} from '@/app/lib/validation/guild-display-name'
const logger = createComponentLogger('components.clusters.GuildJoinFlow')

interface ClusterInfo {
  cluster_code: string
  display_name: string
  max_guilds: number
}

interface ValidateInviteResponse {
  valid: boolean
  cluster?: ClusterInfo
  /** A bad code returns a string; a rejected request (401, 429) returns `{ error: { code, message } }`. */
  error?: unknown
}

interface JoinClusterResult {
  success: boolean
  action?: string
  cluster?: ClusterInfo
  error?: string
  [key: string]: unknown
}

interface ValidateApiKeyResponse {
  valid?: boolean
  details?: { guildInfo?: { guildName?: string | null } }
}

// Shorter strings can't be a Tacticus API key; skip the lookup.
const MIN_API_KEY_LENGTH = 20

interface GuildJoinFlowProps {
  onBusyChange?: (busy: boolean) => void
  initialGuild?: {
    guildCode: string
    displayName: string
    tagline: string
    description: string
    logoUrl: string
  }
  initialInviteCode?: string
  onJoinSuccess?: (result: JoinClusterResult) => void
  onCancel?: () => void
}

export default function GuildJoinFlow({
  initialInviteCode,
  initialGuild,
  onBusyChange,
  onJoinSuccess,
  onCancel
}: GuildJoinFlowProps) {
  const [step, setStep] = useState<'validate' | 'guild_info' | 'success'>(
    'validate'
  )
  const [loading, setLoading] = useState(false)
  const [inviteCode, setInviteCode] = useState(initialInviteCode || '')
  const [clusterInfo, setClusterInfo] = useState<ClusterInfo | null>(null)
  const [guildData, setGuildData] = useState({
    guildCode: '',
    displayName: '',
    apiKey: '',
    tagline: '',
    description: '',
    logoUrl: '',
    ...initialGuild
  })
  const [errors, setErrors] = useState<Record<string, string>>({})
  // The in-game name last filled in, so a later lookup can replace it but never a typed name.
  const apiFilledName = useRef<string | null>(null)
  // The key in the field now; a lookup for any other key is stale and dropped.
  const currentApiKey = useRef('')
  const [nameFromApi, setNameFromApi] = useState(false)
  const { toast } = useToast()

  const prefillDisplayNameFromApiKey = async (rawKey: string) => {
    const apiKey = rawKey.trim()
    if (apiKey.length < MIN_API_KEY_LENGTH) return
    const current = guildData.displayName.trim()
    if (current && current !== apiFilledName.current) return

    try {
      const response = await fetch('/api/validate-api-key', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ apiKey })
      })
      if (!response.ok) return
      const result: ValidateApiKeyResponse = await response.json()
      if (currentApiKey.current.trim() !== apiKey) return
      if (!result.valid) return
      const nameCheck = validateGuildDisplayName(
        result.details?.guildInfo?.guildName
      )
      if (!nameCheck.ok) return
      const inGameName = nameCheck.value

      setGuildData((previous) => {
        const typed = previous.displayName.trim()
        if (typed && typed !== apiFilledName.current) return previous
        return { ...previous, displayName: inGameName }
      })
      apiFilledName.current = inGameName
      setNameFromApi(true)
    } catch (error) {
      // The leader can still type the name; the server also falls back to it.
      logger.warn({ error }, 'Could not look up the in-game guild name')
    }
  }

  const handleValidateCode = useCallback(async () => {
    if (!inviteCode.trim()) {
      setErrors({ inviteCode: 'Invite code is required' })
      return
    }

    setLoading(true)
    setErrors({})

    try {
      const response = await fetch(
        `/api/clusters/join?invite_code=${encodeURIComponent(inviteCode)}`
      )
      const result: ValidateInviteResponse = await response.json()

      // Only a rejected code has a string error; a rejected request's error object must
      // not reach state (React throws rendering it).
      if (!response.ok) {
        setErrors({
          inviteCode: extractErrorMessage(
            result,
            'Unable to validate the invite code. Please try again.'
          )
        })
        return
      }

      if (result.valid && result.cluster) {
        setClusterInfo(result.cluster)
        setStep('guild_info')
        requestAnimationFrame(() =>
          document.getElementById('joining-guild')?.focus()
        )
        logger.info(
          {
            inviteCode: inviteCode.substring(0, 3) + '***',
            clusterCode: result.cluster.cluster_code
          },
          'Invite code validated'
        )
      } else {
        setErrors({
          inviteCode: extractErrorMessage(result, 'Invalid invite code')
        })
      }
    } catch (error) {
      logger.error({ error }, 'Error validating invite code')
      setErrors({ inviteCode: 'Failed to validate invite code' })
    } finally {
      setLoading(false)
    }
  }, [inviteCode])

  const attempted = useRef(false)
  useEffect(() => {
    if (initialInviteCode && !attempted.current) {
      attempted.current = true
      void handleValidateCode()
    }
  }, [initialInviteCode, handleValidateCode])

  const handleJoinCluster = async () => {
    const newErrors: Record<string, string> = {}
    if (loading) return
    if (!guildData.guildCode.trim())
      newErrors.guildCode = 'Guild code is required'
    // With an API key, a blank name is filled from the in-game name on the server.
    const leaveNameToServer =
      !guildData.displayName.trim() && Boolean(guildData.apiKey.trim())
    if (!leaveNameToServer) {
      const displayNameCheck = validateGuildDisplayName(guildData.displayName)
      if (!displayNameCheck.ok) newErrors.displayName = displayNameCheck.error
    }

    if (Object.keys(newErrors).length > 0) {
      setErrors(newErrors)
      requestAnimationFrame(() =>
        document
          .getElementById(newErrors.guildCode ? 'join-code' : 'join-name')
          ?.focus()
      )
      return
    }

    setLoading(true)
    onBusyChange?.(true)
    setErrors({})

    try {
      const response = await fetch('/api/clusters/join', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          inviteCode,
          guildData
        })
      })

      const result: JoinClusterResult = await response.json()

      if (response.ok && result.success) {
        const joinedGuild = result.guild as
          { display_name?: unknown } | undefined
        const joinedName =
          typeof joinedGuild?.display_name === 'string'
            ? joinedGuild.display_name
            : guildData.displayName.trim()
        setGuildData((previous) => ({ ...previous, displayName: joinedName }))
        setStep('success')
        toast.success(
          'Joined cluster',
          `${joinedName} has joined ${clusterInfo?.display_name}`
        )
        logger.info(
          {
            guildCode: guildData.guildCode,
            clusterCode: clusterInfo?.cluster_code,
            action: result.action
          },
          'Guild joined cluster successfully'
        )

        if (onJoinSuccess) {
          onJoinSuccess(result)
        }
      } else {
        throw new Error(extractErrorMessage(result, 'Failed to join cluster'))
      }
    } catch (error) {
      logger.error({ error }, 'Error joining cluster')
      const errorMessage =
        error instanceof Error ? error.message : 'Failed to join cluster'
      toast.error('Join Failed', errorMessage)
      setErrors({ general: errorMessage })
    } finally {
      setLoading(false)
      onBusyChange?.(false)
    }
  }

  const cancel = onCancel && step !== 'success' && (
    <Button
      type="button"
      className="min-h-11 text-sm"
      onClick={onCancel}
      variant="ghost"
      disabled={loading}
    >
      Cancel
    </Button>
  )
  const error = (key: string) =>
    errors[key] && (
      <p
        role="alert"
        id={'join-error-' + key}
        className="mt-1 border-l-2 border-(--danger) pl-2 text-sm text-primary-wh40k"
      >
        {errors[key]}
      </p>
    )
  if (step === 'validate')
    return (
      <div className="space-y-3 text-sm text-primary-wh40k">
        <p className="text-secondary-wh40k">
          Enter the code from a cluster leader. You can check the cluster before
          joining.
        </p>
        <div className="space-y-1">
          <label htmlFor="join-invite" className="block font-semibold">
            Invite code
          </label>
          <Input
            value={inviteCode}
            id="join-invite"
            disabled={loading}
            aria-invalid={!!errors.inviteCode}
            aria-describedby={
              errors.inviteCode ? 'join-error-inviteCode' : undefined
            }
            onChange={(e) => {
              setInviteCode(e.target.value.trim().toUpperCase())
              setErrors({})
            }}
            onKeyDown={(e) => {
              if (
                e.key === 'Enter' &&
                inviteCode.trim() &&
                !e.nativeEvent.isComposing
              ) {
                e.preventDefault()
                void handleValidateCode()
              }
            }}
            autoComplete="off"
            spellCheck={false}
            placeholder="Enter your invite code"
            className="min-h-11 font-mono"
            maxLength={20}
          />
          {error('inviteCode')}
        </div>
        <div className="flex flex-wrap justify-end gap-2">
          {cancel}
          <Button
            type="button"
            onClick={handleValidateCode}
            disabled={loading || !inviteCode.trim()}
            className="min-h-11 gap-2 text-sm"
          >
            {loading ? 'Checking…' : 'Validate code'}
            <ArrowRight aria-hidden="true" className="size-4" />
          </Button>
        </div>
      </div>
    )
  if (step === 'success')
    return (
      <div role="status" className="space-y-2 text-sm">
        <p className="flex items-center gap-2 text-base font-semibold wrap-anywhere">
          <CheckCircle aria-hidden="true" className="size-5 shrink-0" />
          {guildData.displayName} joined {clusterInfo?.display_name}.
        </p>
        <a
          href="/leaderboards"
          className="inline-flex min-h-11 items-center text-primary-wh40k underline"
        >
          Open leaderboards
        </a>
      </div>
    )
  return (
    <div className="space-y-(--kit-pad) text-sm text-primary-wh40k">
      <h3
        id="joining-guild"
        tabIndex={-1}
        className="scroll-mt-20 text-base font-semibold wrap-anywhere"
      >
        Joining: {clusterInfo?.display_name}
      </h3>
      <div className="grid items-start gap-(--kit-gap) sm:grid-cols-2">
        <div className="space-y-1">
          <label htmlFor="join-code" className="block font-semibold">
            Guild code *
          </label>
          <Input
            id="join-code"
            className="min-h-11"
            disabled={loading}
            value={guildData.guildCode}
            onChange={(e) =>
              setGuildData({
                ...guildData,
                guildCode: e.target.value.trim().toUpperCase()
              })
            }
            placeholder="YOUR_GUILD"
            required
            maxLength={20}
            aria-invalid={!!errors.guildCode}
            aria-describedby={
              errors.guildCode ? 'join-error-guildCode' : undefined
            }
          />
          {error('guildCode')}
        </div>
        <div className="space-y-1">
          <label htmlFor="join-name" className="block font-semibold">
            Display name
          </label>
          <Input
            id="join-name"
            className="min-h-11"
            disabled={loading}
            value={guildData.displayName}
            onChange={(e) => {
              setGuildData({ ...guildData, displayName: e.target.value })
              setNameFromApi(e.target.value === apiFilledName.current)
            }}
            placeholder="Your Guild Name"
            maxLength={GUILD_DISPLAY_NAME_MAX_LENGTH}
            aria-invalid={!!errors.displayName}
            aria-describedby={
              errors.displayName ? 'join-error-displayName' : undefined
            }
          />
          {nameFromApi && !errors.displayName && (
            <p className="text-xs text-secondary-wh40k">
              Filled in from your in-game guild name. You can edit it.
            </p>
          )}
          {error('displayName')}
        </div>
      </div>
      {process.env.NEXT_PUBLIC_RUNTIME_PROFILE !== 'desktop' && (
        <div className="space-y-1">
          <label htmlFor="join-key" className="block font-semibold">
            Guild API key
          </label>
          <Input
            id="join-key"
            disabled={loading}
            type="password"
            className="min-h-11"
            value={guildData.apiKey}
            autoComplete="off"
            aria-describedby="join-key-help"
            data-lpignore="true"
            data-1p-ignore
            data-bwignore="true"
            onChange={(e) => {
              currentApiKey.current = e.target.value
              // A name filled from the previous key belongs to that guild.
              const filledFromOldKey =
                apiFilledName.current !== null &&
                guildData.displayName === apiFilledName.current
              setGuildData({
                ...guildData,
                apiKey: e.target.value,
                ...(filledFromOldKey ? { displayName: '' } : {})
              })
              if (filledFromOldKey) {
                apiFilledName.current = null
                setNameFromApi(false)
              }
            }}
            onBlur={(e) => {
              void prefillDisplayNameFromApiKey(e.target.value)
            }}
            placeholder="For immediate sync setup"
          />
          <p id="join-key-help" className="text-xs text-secondary-wh40k">
            A matching key verifies an existing guild and can fill in a blank
            display name.
          </p>
        </div>
      )}
      <details className="rounded-lg border border-(--card-border) px-3">
        <summary className="min-h-11 cursor-pointer py-3 font-semibold">
          Guild profile
        </summary>
        <div className="space-y-2 pb-3">
          {(
            [
              ['tagline', 'Tagline'],
              ['description', 'Description'],
              ['logoUrl', 'Logo URL']
            ] as const
          ).map(([id, label]) => (
            <div key={id} className="space-y-1">
              <label className="block font-medium" htmlFor={'join-' + id}>
                {label}
              </label>
              {id === 'description' ? (
                <textarea
                  id={'join-' + id}
                  disabled={loading}
                  rows={3}
                  className="w-full rounded-lg border border-(--card-border) bg-(--card-bg) px-3 py-2"
                  value={guildData[id]}
                  onChange={(e) =>
                    setGuildData({ ...guildData, [id]: e.target.value })
                  }
                />
              ) : (
                <Input
                  id={'join-' + id}
                  className="min-h-11"
                  disabled={loading}
                  value={guildData[id]}
                  onChange={(e) =>
                    setGuildData({ ...guildData, [id]: e.target.value })
                  }
                />
              )}
            </div>
          ))}
        </div>
      </details>
      {error('general')}
      <div className="flex flex-wrap justify-between gap-1">
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="min-h-11 text-sm"
          disabled={loading}
          onClick={() => {
            setStep('validate')
            setErrors({})
          }}
        >
          Back
        </Button>
        {cancel}
        <Button
          type="button"
          className="min-h-11 text-sm"
          size="sm"
          onClick={handleJoinCluster}
          disabled={loading}
        >
          {loading ? 'Joining…' : 'Join cluster'}
        </Button>
      </div>
    </div>
  )
}

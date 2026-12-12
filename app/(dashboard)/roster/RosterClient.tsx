'use client'

import { useState, useEffect, useRef, useCallback } from 'react'
import Link from 'next/link'
import {
  AlertCircle,
  RefreshCw,
  Key,
  Loader2,
  Edit2,
  Check,
  X
} from 'lucide-react'
import { EmptyState, PageHeader, Panel } from '@tacticus/ui-kit'
import { RosterLinks, rosterActionClass } from './components/RosterActions'
import { dbClient } from '@/app/lib/db/client'
import { CURRENT_USER_PLAYER_MAPPING } from '@/app/lib/player-mapping-relations'
import { useClusterContext } from '@/app/hooks/useClusterContext'
import {
  mergeRosterUnits,
  type RosterUnit
} from '@/app/(dashboard)/roster/utils/roster-helpers'
import {
  RosterCollection,
  useRosterCollection
} from './components/RosterCollection'
import { MemberName } from '@/app/components/ui/MemberName'
import { safeExternalHttpUrl } from '@/app/lib/validation/auth'

interface RosterClientProps {
  desktopMode?: boolean
  hasApiKey: boolean
  playerName: string
  guildCode?: string
  tacticusShareUrl?: string
}

export default function RosterClient({
  desktopMode = false,
  hasApiKey,
  playerName,
  guildCode,
  tacticusShareUrl: initialShareUrl
}: RosterClientProps) {
  const { userId } = useClusterContext()
  const [units, setUnits] = useState<RosterUnit[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [errorCode, setErrorCode] = useState<string | null>(null)
  const [noCache, setNoCache] = useState(false)
  const [cachedAt, setCachedAt] = useState<string | null>(null)

  const collection = useRosterCollection(units)

  const [tacticusShareUrl, setTacticusShareUrl] = useState(() =>
    safeExternalHttpUrl(initialShareUrl)
  )
  const [editingUrl, setEditingUrl] = useState(false)
  const [urlInput, setUrlInput] = useState(initialShareUrl || '')
  const [savingUrl, setSavingUrl] = useState(false)
  const editButton = useRef<HTMLButtonElement>(null)
  const urlField = useRef<HTMLInputElement>(null)
  const cancelEditing = () => {
    setEditingUrl(false)
    setUrlError(null)
    setUrlInput(tacticusShareUrl)
    requestAnimationFrame(() => editButton.current?.focus())
  }
  const [urlError, setUrlError] = useState<string | null>(null)

  const fetchRoster = useCallback(async () => {
    setLoading(true)
    setError(null)
    setErrorCode(null)

    try {
      const response = await fetch('/api/player/roster')
      const data = await response.json()

      if (!response.ok) {
        const errorMsg =
          typeof data.error === 'object' ? data.error?.message : data.error
        setError(errorMsg || 'Failed to fetch roster')
        setErrorCode(data.code || null)
        return
      }
      setNoCache(desktopMode && data.cachePresent === false)
      setCachedAt(
        typeof data.cachedAt === 'string' &&
          Number.isFinite(Date.parse(data.cachedAt))
          ? data.cachedAt
          : null
      )

      const mergedUnits = mergeRosterUnits(
        Array.isArray(data.units) ? data.units : [],
        Array.isArray(data.machinesOfWar) ? data.machinesOfWar : []
      )
      setUnits(mergedUnits)
    } catch {
      setError('Failed to connect to server')
    } finally {
      setLoading(false)
    }
  }, [desktopMode])

  useEffect(() => {
    if (hasApiKey || desktopMode) {
      fetchRoster()
    } else {
      setLoading(false)
    }
  }, [hasApiKey, desktopMode, fetchRoster])

  const handleSaveUrl = async () => {
    if (!userId) return

    const safeUrl = safeExternalHttpUrl(urlInput)
    if (urlInput && !safeUrl) {
      setUrlError(
        'Planner URL must be an HTTP or HTTPS URL without credentials.'
      )
      return
    }

    setUrlError(null)
    setSavingUrl(true)
    try {
      const supabase = dbClient()

      const { error } = await supabase
        .from(CURRENT_USER_PLAYER_MAPPING)
        .update({ tacticus_share_url: safeUrl || null })
        .eq('user_id', userId)
        .eq('is_current', true)

      if (error) throw error
      setTacticusShareUrl(safeUrl)
      setEditingUrl(false)
      requestAnimationFrame(() => editButton.current?.focus())
    } catch (err) {
      console.error('Failed to save URL:', err)
      setUrlError(
        'Planner URL could not be saved. Your previous link was kept.'
      )
    } finally {
      setSavingUrl(false)
    }
  }

  const needsKey = !desktopMode && (!hasApiKey || errorCode === 'NO_API_KEY')
  const missingSnapshot = desktopMode && noCache
  const editLabel = tacticusShareUrl ? 'Edit Planner URL' : 'Add Planner URL'
  if (needsKey || loading || error || missingSnapshot) {
    return (
      <div className="mx-auto max-w-4xl">
        <PageHeader title="My Roster" />
        <Panel>
          {loading && !needsKey ? (
            <div
              role="status"
              className="flex min-h-32 items-center justify-center gap-2 text-sm text-secondary-wh40k"
            >
              <Loader2 className="size-5 animate-spin" aria-hidden="true" />
              {desktopMode
                ? 'Loading saved roster…'
                : 'Loading roster from Tacticus…'}
            </div>
          ) : needsKey ? (
            <EmptyState
              icon={Key}
              title="Connect your roster"
              action={
                <Link
                  href="/profile/edit"
                  className="btn-wh40k inline-flex min-h-11 items-center"
                >
                  Configure API Key
                </Link>
              }
            >
              Add your Player API key in profile settings to see your characters
              and compare their abilities.
            </EmptyState>
          ) : error ? (
            <div role="alert">
              <EmptyState
                icon={AlertCircle}
                title="Couldn’t load your roster"
                action={
                  <button
                    type="button"
                    onClick={fetchRoster}
                    className={rosterActionClass}
                  >
                    <RefreshCw aria-hidden="true" className="size-4" />
                    Try again
                  </button>
                }
              >
                {error}
              </EmptyState>
            </div>
          ) : (
            <EmptyState
              title="No saved roster yet"
              action={
                <button
                  type="button"
                  onClick={fetchRoster}
                  className={rosterActionClass}
                >
                  Refresh cached roster
                </button>
              }
            >
              Use File → API access → Sync my roster, then refresh this page.
            </EmptyState>
          )}
        </Panel>
      </div>
    )
  }

  return (
    <div className="mx-auto max-w-7xl">
      <PageHeader
        title="My Roster"
        description={
          <>
            <MemberName value={playerName} />
            &apos;s character collection
            {desktopMode && cachedAt && (
              <span className="mt-1 block">
                Saved for offline use{' '}
                <time dateTime={cachedAt}>
                  {new Date(cachedAt)
                    .toISOString()
                    .replace('T', ' ')
                    .replace('.000Z', ' UTC')}
                </time>
                . Local player identity remains unverified.
              </span>
            )}
          </>
        }
        actions={
          <>
            <RosterLinks
              playerName={playerName}
              guildCode={guildCode}
              planner={tacticusShareUrl}
              personal
            />
            <button
              type="button"
              className={rosterActionClass}
              ref={editButton}
              aria-label={editLabel}
              title={editLabel}
              aria-expanded={editingUrl}
              disabled={savingUrl}
              onClick={() => {
                if (editingUrl) {
                  cancelEditing()
                  return
                }
                setUrlInput(tacticusShareUrl)
                setUrlError(null)
                setEditingUrl(true)
                requestAnimationFrame(() => urlField.current?.focus())
              }}
            >
              <Edit2 aria-hidden="true" className="size-4" />
              {!tacticusShareUrl && (
                <span className="hidden sm:inline">Add Planner URL</span>
              )}
            </button>
            <button
              type="button"
              onClick={fetchRoster}
              className={rosterActionClass}
              disabled={savingUrl}
            >
              <RefreshCw className="size-4" aria-hidden="true" />
              {desktopMode ? 'Refresh cached roster' : 'Refresh'}
            </button>
          </>
        }
      />
      {editingUrl && (
        <form
          className="mb-3 space-y-2 rounded-xl border border-(--card-border) bg-(--card-bg) p-3"
          noValidate
          onSubmit={(event) => {
            event.preventDefault()
            if (!savingUrl) void handleSaveUrl()
          }}
          onKeyDown={(event) => {
            if (event.key === 'Escape' && !savingUrl) {
              event.preventDefault()
              cancelEditing()
            }
          }}
        >
          <label
            htmlFor="planner-url"
            className="block text-sm font-semibold text-primary-wh40k"
          >
            Planner URL
          </label>
          <div className="flex flex-wrap gap-2">
            <input
              ref={urlField}
              id="planner-url"
              type="url"
              value={urlInput}
              onChange={(event) => {
                setUrlInput(event.target.value)
                setUrlError(null)
              }}
              maxLength={2048}
              aria-invalid={Boolean(urlError)}
              aria-describedby={urlError ? 'planner-url-error' : undefined}
              placeholder="https://tacticusplanner.com/..."
              className="input-wh40k h-11 min-w-0 flex-1 basis-60"
              disabled={savingUrl}
            />
            <button
              type="submit"
              className={rosterActionClass}
              disabled={savingUrl || !userId}
            >
              <Check className="size-4" aria-hidden="true" />
              {savingUrl ? 'Saving…' : 'Save'}
            </button>
            <button
              type="button"
              className={rosterActionClass}
              disabled={savingUrl}
              onClick={cancelEditing}
            >
              <X className="size-4" aria-hidden="true" />
              Cancel
            </button>
          </div>
          {urlError && (
            <p
              id="planner-url-error"
              role="alert"
              className="text-sm font-semibold text-primary-wh40k"
            >
              {urlError}
            </p>
          )}
        </form>
      )}
      <RosterCollection {...collection} />
    </div>
  )
}

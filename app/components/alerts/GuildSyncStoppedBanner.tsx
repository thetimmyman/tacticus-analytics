'use client'

/**
 * In-app signal for a guild whose data sync has stopped. Dismissal is per
 * session and incident id, since acknowledging does not resolve the incident.
 */

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { ArrowRight, CloudOff, X } from 'lucide-react'
import { formatGuildDisplayLabel } from '@/app/lib/format/guild'
import type { OpenGuildSyncIncident } from '@/app/lib/data/guild-sync-incident'

const DISMISS_KEY_PREFIX = 'ta.guild-sync-banner.dismissed:'

function dismissKey(incidentId: string): string {
  return `${DISMISS_KEY_PREFIX}${incidentId}`
}

function readDismissed(incidentId: string): boolean {
  try {
    return globalThis.sessionStorage?.getItem(dismissKey(incidentId)) === 'true'
  } catch {
    // Storage failures must never suppress or crash this signal.
    return false
  }
}

// No incident means the guild recovered; a later incident with the same id must show again.
function clearDismissals(): void {
  try {
    const storage = globalThis.sessionStorage
    if (!storage) return
    for (let i = storage.length - 1; i >= 0; i--) {
      const key = storage.key(i)
      if (key?.startsWith(DISMISS_KEY_PREFIX)) storage.removeItem(key)
    }
  } catch {
    // Storage failures only mean an old dismissal may linger.
  }
}

function formatDate(value: string | null): string | null {
  if (!value) return null
  const parsed = new Date(value)
  if (Number.isNaN(parsed.getTime())) return null
  // UTC with minutes, so "since" stays true for a sync later the same day and server/client render alike.
  const iso = parsed.toISOString()
  return `${iso.slice(0, 10)} ${iso.slice(11, 16)} UTC`
}

interface GuildSyncStoppedBannerProps {
  incident: OpenGuildSyncIncident | null
}

export function GuildSyncStoppedBanner({
  incident
}: GuildSyncStoppedBannerProps) {
  const path = usePathname()
  const incidentId = incident?.incidentId ?? null
  const [dismissed, setDismissed] = useState(false)

  useEffect(() => {
    if (!incidentId) clearDismissals()
    setDismissed(incidentId ? readDismissed(incidentId) : false)
  }, [incidentId])

  if (!incident || dismissed) return null

  const guildLabel = formatGuildDisplayLabel({
    display_name: incident.guildDisplayName,
    guild_code: incident.guildCode
  })
  const ownerLabel = incident.keyOwnerDisplayName
  const date = formatDate(incident.lastSuccessfulSyncAt)
  const sinceText = date ? ` since ${date}` : ''

  const onDismiss = () => {
    setDismissed(true)
    try {
      globalThis.sessionStorage?.setItem(
        dismissKey(incident.incidentId),
        'true'
      )
    } catch {
      // Losing dismissal only means the banner stays.
    }
  }

  const heading =
    incident.reason === 'stale'
      ? `${guildLabel}: guild data is out of date`
      : `${guildLabel}: data sync has stopped`

  const body = {
    invalid_key: `The Tacticus key ${ownerLabel ? `added by ${ownerLabel} ` : ''}is no longer valid. No new data has synced${sinceText}.`,
    no_key: `This guild has no Tacticus API key. No new data has synced${sinceText}.`,
    auto_sync_off: `Automatic sync is turned off for this guild. No new data has synced${sinceText}.`,
    stale: date
      ? `No new data has synced since ${date}.`
      : 'No data has synced yet.'
  }[incident.reason]
  const next =
    incident.reason === 'stale'
      ? 'Saving the key again checks it and requests a sync. If data stays out of date, check the last successful sync before retrying.'
      : 'Any member can restore raid and roster updates with a working Guild & Guild Raid key.'
  const ctaText =
    incident.reason === 'stale' ? 'Check the API key' : 'Fix the API key'

  return (
    <div
      role="alert"
      aria-label="Guild data sync stopped"
      className="mb-(--kit-gap) min-w-0 rounded-lg border border-(--card-border) border-l-4 border-l-(--danger) bg-(--card-bg) px-3 py-2 text-sm text-primary-wh40k"
    >
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
        <div className="flex min-w-0 flex-1 basis-[36rem] items-start gap-2 py-1">
          <CloudOff
            aria-hidden
            className="mt-0.5 size-5 shrink-0 text-(--danger)"
          />
          <div className="min-w-0 wrap-anywhere">
            <h2 className="font-bold">{heading}</h2>
            <p className="mt-0.5 text-secondary-wh40k">
              {body} {next}
            </p>
          </div>
        </div>
        <div className="flex min-w-0 flex-wrap items-center gap-1 max-[380px]:text-xs">
          {path !== '/api-keys' && (
            <Link
              href="/api-keys"
              className="inline-flex min-h-11 items-center gap-1 rounded-md border border-(--card-border) px-2 font-semibold text-primary-wh40k sm:px-3 hover:bg-(--hover-bg)"
            >
              {ctaText}
              <ArrowRight
                className="size-4 shrink-0 max-[380px]:hidden"
                aria-hidden
              />
            </Link>
          )}
          {incident.viewerIsLeadership && (
            <Link
              href="/guild-management/settings?tab=integrations"
              className="inline-flex min-h-11 items-center rounded-md px-1.5 font-medium underline sm:px-2 underline-offset-4 hover:bg-(--hover-bg)"
            >
              Guild Settings
            </Link>
          )}
          <button
            type="button"
            onClick={onDismiss}
            className="inline-flex size-11 items-center justify-center rounded-md text-secondary-wh40k hover:bg-(--hover-bg) hover:text-primary-wh40k"
            title="Dismiss for this session"
            aria-label="Dismiss for this session"
          >
            <X aria-hidden className="size-5" />
          </button>
        </div>
      </div>
    </div>
  )
}

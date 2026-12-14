'use client'

import { useState, useMemo } from 'react'
import { dbClient } from '@/app/lib/db/client'
import { CURRENT_USER_PLAYER_MAPPING } from '@/app/lib/player-mapping-relations'
import { zoneLabel, offsetMinutes } from './activity-hours'

const zones = [
  'UTC',
  'America/New_York',
  'America/Chicago',
  'America/Denver',
  'America/Los_Angeles',
  'Europe/London',
  'Europe/Paris',
  'Europe/Berlin',
  'Europe/Moscow',
  'Asia/Dubai',
  'Asia/Kolkata',
  'Asia/Kathmandu',
  'Asia/Singapore',
  'Asia/Tokyo',
  'Australia/Sydney',
  'Pacific/Auckland'
]

export function ActivityZone({
  initial,
  value,
  change
}: {
  initial: string
  value: string
  change: (value: string) => void
}) {
  const [saved, setSaved] = useState(initial)
  const [state, setState] = useState<'idle' | 'busy' | 'failed' | 'success'>(
    'idle'
  )
  const options = useMemo(() => [...new Set([initial, ...zones])], [initial])
  const extra =
    typeof Intl.supportedValuesOf === 'function'
      ? Intl.supportedValuesOf('timeZone').filter((z) => !options.includes(z))
      : []
  const busy = state === 'busy'
  const choose = (zone: string) => {
    setState('idle')
    change(zone)
  }
  async function save() {
    if (busy || value === saved) return
    setState('busy')
    try {
      const db = dbClient()
      const {
        data: { user }
      } = await db.auth.getUser()
      if (!user) throw new Error('Sign in required')
      const { data, error } = await db
        .from(CURRENT_USER_PLAYER_MAPPING)
        .update({ timezone: value })
        .eq('user_id', user.id)
        .eq('is_current', true)
        .select('timezone')
        .maybeSingle()
      if (error || data?.timezone !== value)
        throw new Error('Time zone not saved')
      setSaved(value)
      setState('success')
    } catch {
      setState('failed')
    }
  }
  return (
    <div className="min-w-0">
      <div className="flex flex-wrap items-center gap-2">
        <label className="flex min-w-0 flex-1 basis-60 items-center gap-2 text-sm font-semibold">
          <span className="shrink-0">Time zone</span>
          <select
            disabled={busy}
            className="min-h-11 min-w-0 flex-1 rounded-lg bg-(--card-bg) pl-2 font-normal text-primary-wh40k"
            value={value}
            onChange={(e) => choose(e.target.value)}
          >
            {options.map((zone) => (
              <option key={zone} value={zone}>
                {zone === 'UTC'
                  ? 'UTC'
                  : zone.split('/').at(-1)?.replaceAll('_', ' ') +
                    ' · ' +
                    zoneLabel(offsetMinutes(zone))}
              </option>
            ))}
            {extra.length > 0 && (
              <optgroup label="More time zones">
                {extra.map((zone) => (
                  <option key={zone} value={zone}>
                    {zone.replaceAll('_', ' ')}
                  </option>
                ))}
              </optgroup>
            )}
          </select>
        </label>
        {value !== saved && (
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              disabled={busy}
              className="min-h-11 rounded-lg px-2 text-sm font-semibold hover:bg-(--hover-bg)"
              onClick={() => choose(saved)}
            >
              Undo
            </button>
            <button
              type="button"
              disabled={busy}
              className="min-h-11 rounded-lg border border-(--primary) px-3 text-sm font-semibold hover:bg-(--hover-bg)"
              onClick={() => void save()}
            >
              {busy ? 'Saving…' : 'Save to profile'}
            </button>
          </div>
        )}
      </div>
      {state === 'failed' ? (
        <p role="alert" className="mt-1 text-sm">
          Couldn’t save this time zone. You can still preview it here.
        </p>
      ) : state === 'success' ? (
        <p role="status" className="mt-1 text-sm">
          Time zone saved to your profile.
        </p>
      ) : null}
    </div>
  )
}

'use client'

import { useMemo } from 'react'
import Link from 'next/link'
import { X, Check, LocateFixed, Undo2 } from 'lucide-react'
import { Button } from '@tacticus/ui-kit'
import { useHasMounted } from '@/app/lib/hooks/useHasMounted'
import { useTheme } from '@/app/components/ThemeProvider'
import {
  collections,
  themeLibrary
} from '@/app/components/theme-library/catalogue'
import type { Draft } from './profile-draft'

const commonZones = [
  'UTC',
  'America/New_York',
  'America/Chicago',
  'America/Denver',
  'America/Los_Angeles',
  'Europe/London',
  'Europe/Paris',
  'Asia/Tokyo',
  'Australia/Sydney'
]
function localZones() {
  try {
    return {
      device: Intl.DateTimeFormat().resolvedOptions().timeZone,
      other:
        typeof Intl.supportedValuesOf === 'function'
          ? Intl.supportedValuesOf('timeZone')
          : []
    }
  } catch {
    return undefined
  }
}

export const inputStyle =
  'block min-h-11 w-full min-w-0 scroll-my-32 rounded-lg border border-(--card-border) bg-(--input-bg) px-3 text-base text-primary-wh40k focus-visible:outline-2 focus-visible:outline-(--accent) sm:text-sm'
const labelStyle = 'mb-1 block text-sm font-semibold text-primary-wh40k'
const linkStyle =
  'inline-flex min-h-11 items-center rounded-md text-sm font-medium text-(--accent) underline underline-offset-4'

interface Props {
  desktop: boolean
  canManageDiscord: boolean
  controlled: boolean
  saved: Draft
  draft: Draft
  invalid: boolean
  change: (edits: Partial<Draft>) => void
  guard: (href: string) => void
}

export function EditProfileCoreFields({
  desktop,
  controlled,
  canManageDiscord,
  saved,
  draft,
  invalid,
  change,
  guard
}: Props) {
  const { availableThemes, defaultThemeCode } = useTheme()
  const options = useMemo(
    () =>
      themeLibrary(
        [
          { code: 'guild', name: 'Guild default', category: 'guild' },
          ...availableThemes.filter(({ code }) => code !== 'guild')
        ],
        defaultThemeCode
      ),
    [availableThemes, defaultThemeCode]
  )
  const hydrated = useHasMounted()
  const zones = useMemo(() => (hydrated ? localZones() : undefined), [hydrated])
  const preferred = new Set(
    [saved.timezone, zones?.device, ...commonZones].filter(Boolean)
  )
  const themeChanged = saved.theme_preference !== draft.theme_preference
  const current = options.find((item) => item.code === draft.theme_preference)
  return (
    <div className="grid min-w-0 gap-x-4 gap-y-3 sm:grid-cols-2">
      <div className="min-w-0">
        <label htmlFor="profile-zone" className={labelStyle}>
          Time zone
        </label>
        <select
          id="profile-zone"
          className={inputStyle}
          value={draft.timezone}
          onChange={(e) => change({ timezone: e.target.value })}
        >
          <option value="">No preference</option>
          <optgroup label="Quick choices">
            {[...preferred].map((zone) => (
              <option key={zone} value={zone}>
                {zone?.replaceAll('_', ' ')}
              </option>
            ))}
          </optgroup>
          {!!zones?.other.length && (
            <optgroup label="All other time zones">
              {zones.other
                .filter((zone) => !preferred.has(zone))
                .map((zone) => (
                  <option key={zone} value={zone}>
                    {zone.replaceAll('_', ' ')}
                  </option>
                ))}
            </optgroup>
          )}
        </select>
        {zones?.device &&
          (draft.timezone === zones.device ? (
            <span className="mt-1.5 inline-flex items-center gap-1.5 text-xs text-secondary-wh40k">
              <Check className="size-4" aria-hidden />
              Matches this device
            </span>
          ) : (
            <Button
              type="button"
              variant="ghost"
              className="min-h-11 gap-1.5 px-1 text-xs"
              onClick={() => change({ timezone: zones.device })}
            >
              <LocateFixed className="size-4 shrink-0" aria-hidden /> Use device
              time zone
            </Button>
          ))}
      </div>
      <div className="min-w-0">
        <label className={labelStyle} htmlFor="profile-theme">
          Theme
        </label>
        <select
          id="profile-theme"
          className={inputStyle}
          value={draft.theme_preference}
          onChange={(e) => change({ theme_preference: e.target.value })}
        >
          {!options.some((item) => item.code === saved.theme_preference) && (
            <option value={saved.theme_preference}>Previous theme</option>
          )}
          {collections.map((group) => {
            const entries = options.filter((item) => item.group === group)
            return entries.length ? (
              <optgroup key={group} label={group}>
                {entries.map((item) => (
                  <option key={item.code} value={item.code}>
                    {item.name}
                  </option>
                ))}
              </optgroup>
            ) : null
          })}
        </select>
        {themeChanged ? (
          <div className="flex flex-wrap items-center justify-between gap-x-1 text-xs">
            <span role="status" className="text-secondary-wh40k">
              Previewing
            </span>
            <Button
              type="button"
              variant="ghost"
              className="min-h-11 gap-1.5 px-1 text-xs"
              onClick={() =>
                change({ theme_preference: saved.theme_preference })
              }
            >
              <Undo2 aria-hidden className="size-4" />
              Undo preview
            </Button>
          </div>
        ) : current ? (
          <div className="flex flex-wrap items-center justify-between gap-x-2">
            <span className="inline-flex items-center gap-2 text-xs text-secondary-wh40k">
              <span aria-hidden className="flex -space-x-0.5">
                {(['primary', 'accent', 'secondary'] as const).map((token) => (
                  <span
                    key={token}
                    className="size-3.5 rounded-full border border-(--card-border)"
                    style={{ backgroundColor: current.palette[token] }}
                  />
                ))}
              </span>
              {current.code === 'guild' ? 'Follows your guild' : current.group}
            </span>
            <Link
              className={linkStyle}
              href="/profile#appearance"
              onNavigate={(e) => {
                e.preventDefault()
                guard('/profile#appearance')
              }}
            >
              Browse themes
            </Link>
          </div>
        ) : null}
      </div>
      <div className="min-w-0">
        <label className={labelStyle} htmlFor="profile-alias">
          {desktop ? 'Discord display alias' : 'Discord username'}
        </label>
        <input
          className={inputStyle}
          id="profile-alias"
          value={draft.discord_username}
          onChange={(e) => change({ discord_username: e.target.value })}
          readOnly={controlled}
          maxLength={128}
          autoComplete="off"
          spellCheck={false}
          placeholder={controlled ? 'Linked to Discord' : 'Optional'}
        />
        {controlled ? (
          canManageDiscord ? (
            <Link
              className={linkStyle}
              href="/profile#connected-accounts"
              onNavigate={(e) => {
                e.preventDefault()
                guard('/profile#connected-accounts')
              }}
            >
              Manage Discord connection
            </Link>
          ) : (
            <p className="mt-1.5 text-xs text-secondary-wh40k">
              Synced from your linked Discord account.
            </p>
          )
        ) : (
          desktop && (
            <p className="mt-1.5 text-xs text-secondary-wh40k">
              Only shown in this workspace.
            </p>
          )
        )}
      </div>
      <div className="min-w-0">
        <label htmlFor="profile-share" className={labelStyle}>
          Tacticus share URL
        </label>
        <div className="relative">
          <input
            className={inputStyle + (draft.tacticus_share_url ? ' pr-12' : '')}
            id="profile-share"
            type="url"
            inputMode="url"
            placeholder="https://…"
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            value={draft.tacticus_share_url}
            onChange={(e) => change({ tacticus_share_url: e.target.value })}
            aria-invalid={invalid}
            aria-describedby="profile-share-hint"
          />
          {draft.tacticus_share_url && (
            <Button
              type="button"
              variant="ghost"
              className="absolute inset-y-0 right-0 size-11 min-h-11 p-0!"
              aria-label="Clear share URL"
              onClick={() => {
                change({ tacticus_share_url: '' })
                document.getElementById('profile-share')?.focus()
              }}
            >
              <X className="size-4 shrink-0" aria-hidden />
            </Button>
          )}
        </div>
        <p
          id="profile-share-hint"
          className="mt-1.5 text-xs text-secondary-wh40k"
          role={invalid ? 'alert' : undefined}
        >
          {invalid
            ? 'Use an http:// or https:// link without sign-in details, up to 2,048 characters.'
            : 'Leave blank to remove the link.'}
        </p>
      </div>
    </div>
  )
}

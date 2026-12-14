'use client'

import { useId } from 'react'
import { Button, Switch } from '@tacticus/ui-kit'
import { formatGuildDisplayLabel } from '@/app/lib/format/guild'
import {
  GUILD_DISPLAY_NAME_MAX_LENGTH,
  validateGuildDisplayName
} from '@/app/lib/validation/guild-display-name'
import type { Guild } from '../types'
import type { ClaimGuildInfo } from '../hooks/useGuildActions'
import { GuildDialog, GuildFooter, fieldStyle, labelStyle } from './GuildDialog'

interface Props {
  newGuild: Partial<Guild>
  addingGuildPending: boolean
  claimMode: boolean
  claimGuildInfo: ClaimGuildInfo | null
  checkingGuild: boolean
  feedback?: { message: string; failed: boolean } | null
  onNewGuildChange: (guild: Partial<Guild>) => void
  onCheckGuild: (code: string) => void
  onCancel: () => void
  onSubmit: () => void
}

export function AddGuildForm({
  newGuild: draft,
  addingGuildPending: busy,
  claimMode,
  claimGuildInfo,
  checkingGuild,
  feedback,
  onNewGuildChange: change,
  onCheckGuild,
  onCancel,
  onSubmit
}: Props) {
  const id = useId()
  const code = draft.guild_code ?? ''
  const name = draft.display_name ?? ''
  const check =
    !claimMode && name ? validateGuildDisplayName(name) : { ok: true as const }
  const dirty = Boolean(
    code ||
    name ||
    draft.api_key ||
    draft.API_Owner ||
    draft.GR_Ranking != null ||
    draft.GW_Ranking != null ||
    draft.enabled === false
  )
  const ready =
    code.trim().length >= 2 &&
    !checkingGuild &&
    !!draft.api_key?.trim() &&
    check.ok &&
    (claimMode || !!name.trim())
  return (
    <GuildDialog
      busy={busy}
      title={claimMode ? 'Claim guild' : 'Add guild'}
      dirty={dirty}
      onCancel={onCancel}
    >
      {(cancel) => (
        <form
          method="post"
          className="min-w-0 space-y-3"
          onSubmit={(event) => {
            event.preventDefault()
            if (ready && !busy) onSubmit()
          }}
        >
          <fieldset disabled={busy} className="min-w-0 space-y-3">
            <div>
              <label htmlFor={id + '-code'} className={labelStyle}>
                Guild code
              </label>
              <div className="mt-1 flex min-w-0 items-center gap-2">
                <input
                  id={id + '-code'}
                  type="text"
                  autoComplete="off"
                  spellCheck={false}
                  required
                  maxLength={10}
                  value={code}
                  onChange={(e) =>
                    change({
                      ...draft,
                      guild_code: e.currentTarget.value.toUpperCase()
                    })
                  }
                  className={fieldStyle + ' mt-0! flex-1'}
                  aria-describedby={id + '-help'}
                />
                <Button
                  type="button"
                  className="min-h-11 shrink-0 text-sm"
                  variant="outline"
                  disabled={checkingGuild || code.trim().length < 2}
                  onClick={() => onCheckGuild(code)}
                >
                  {checkingGuild ? 'Checking…' : 'Check'}
                </Button>
              </div>
              <p
                id={id + '-help'}
                className="mt-1 text-xs leading-relaxed text-secondary-wh40k"
              >
                Check for an existing guild first. New codes use 2–7 letters.
                Changing the code clears the other fields.
              </p>
              {feedback && !feedback.failed && (
                <p role="status" className="mt-1 text-sm text-primary-wh40k">
                  {feedback.message}
                </p>
              )}
            </div>
            {claimMode && claimGuildInfo ? (
              <div
                className="rounded-lg border border-(--card-border) bg-(--hover-bg) p-3 text-sm text-primary-wh40k"
                role="status"
              >
                <strong className="block wrap-anywhere">
                  {formatGuildDisplayLabel(claimGuildInfo, code)}
                </strong>
                Use this guild’s key to request a link to your cluster. Its
                current settings will be kept.
              </div>
            ) : (
              <>
                <label className={labelStyle}>
                  Guild display name
                  <input
                    className={fieldStyle}
                    required
                    maxLength={GUILD_DISPLAY_NAME_MAX_LENGTH}
                    value={name}
                    autoComplete="off"
                    aria-invalid={!check.ok}
                    aria-describedby={id + '-name'}
                    onChange={(e) =>
                      change({ ...draft, display_name: e.currentTarget.value })
                    }
                  />
                </label>
                <p className="text-xs text-secondary-wh40k" id={id + '-name'}>
                  {check.ok
                    ? 'Visible to everyone. Use a public guild name.'
                    : check.error}
                </p>
              </>
            )}
            <label className={labelStyle}>
              API key
              <input
                className={fieldStyle}
                type="password"
                autoComplete="new-password"
                spellCheck={false}
                required
                value={draft.api_key ?? ''}
                onChange={(e) =>
                  change({ ...draft, api_key: e.currentTarget.value })
                }
              />
            </label>
            <p className="text-xs text-secondary-wh40k">
              Use a key with Guild and Guild Raid permissions.
            </p>
            <label className={labelStyle}>
              API key owner{' '}
              <span className="text-xs font-normal text-secondary-wh40k">
                (optional)
              </span>
              <input
                className={fieldStyle}
                autoComplete="off"
                value={draft.API_Owner ?? ''}
                onChange={(e) =>
                  change({ ...draft, API_Owner: e.currentTarget.value })
                }
              />
            </label>
            {!claimMode && (
              <>
                <details className="group rounded-lg border border-(--card-border) px-3">
                  <summary className="min-h-11 cursor-pointer py-3 text-sm font-semibold">
                    Starting ranks (optional)
                  </summary>
                  <div className="grid grid-cols-2 gap-2 pb-3">
                    {(['GR_Ranking', 'GW_Ranking'] as const).map((key) => (
                      <label key={key} className={labelStyle}>
                        {key === 'GR_Ranking' ? 'Raid rank' : 'War rank'}
                        <input
                          type="number"
                          min={1}
                          step={1}
                          inputMode="numeric"
                          className={fieldStyle}
                          value={draft[key] ?? ''}
                          onChange={(e) =>
                            change({
                              ...draft,
                              [key]:
                                e.currentTarget.value === ''
                                  ? null
                                  : Number(e.currentTarget.value)
                            })
                          }
                        />
                      </label>
                    ))}
                  </div>
                </details>
                <label
                  className="flex min-h-11 cursor-pointer items-center justify-between gap-3 text-sm font-semibold"
                  htmlFor={id + '-enabled'}
                >
                  Guild enabled
                  <Switch
                    id={id + '-enabled'}
                    disabled={busy}
                    checked={draft.enabled !== false}
                    onCheckedChange={(enabled) => change({ ...draft, enabled })}
                  />
                </label>
                {draft.enabled === false && (
                  <p role="status" className="text-sm text-secondary-wh40k">
                    Scheduled sync and new member onboarding will be disabled.
                  </p>
                )}
              </>
            )}
          </fieldset>
          <GuildFooter
            onCancel={cancel}
            busy={busy}
            disabled={!ready}
            label={claimMode ? 'Claim guild' : 'Add guild'}
            error={feedback?.failed ? feedback.message : null}
          />
        </form>
      )}
    </GuildDialog>
  )
}

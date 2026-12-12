'use client'

import { useId, useState } from 'react'
import { Button, Switch } from '@tacticus/ui-kit'
import { formatGuildDisplayLabel } from '@/app/lib/format/guild'
import {
  GUILD_DISPLAY_NAME_MAX_LENGTH,
  validateGuildDisplayName
} from '@/app/lib/validation/guild-display-name'
import { GuildDialog, GuildFooter, fieldStyle, labelStyle } from './GuildDialog'
import { DISABLE_GUILD_CONFIRM_PHRASE } from './DeleteConfirmDialog'
import type { Guild } from '../types'

interface Props {
  guild: Guild
  editedGuild: Guild
  onEditedGuildChange: (row: Guild) => void
  onCancelEdit: () => void
  onSaveEdit: (phrase: string) => void
  onValidateKey: (code: string) => void
  validatingKey: string | null
  saving?: boolean
  error?: string | null
  validationMessage?: string | null
}

export function GuildEditor({
  guild,
  editedGuild: draft,
  onEditedGuildChange: change,
  onCancelEdit,
  onSaveEdit,
  onValidateKey,
  validatingKey,
  saving = false,
  error,
  validationMessage
}: Props) {
  const id = useId()
  const [phrase, setPhrase] = useState('')
  const nameChanged = draft.display_name !== guild.display_name
  const check = nameChanged
    ? validateGuildDisplayName(draft.display_name)
    : { ok: true as const }
  const disabling = guild.enabled && !draft.enabled
  const busy = saving || !!validatingKey
  const dirty = Boolean(
    nameChanged ||
    draft.enabled !== guild.enabled ||
    draft.api_key ||
    guild.API_Owner !== draft.API_Owner
  )
  const replace = !!draft.api_key?.trim()
  const guarded = disabling && phrase !== DISABLE_GUILD_CONFIRM_PHRASE
  const [owner, setOwner] = useState('')
  return (
    <GuildDialog
      title={'Edit ' + formatGuildDisplayLabel(guild)}
      dirty={dirty}
      busy={busy}
      onCancel={onCancelEdit}
    >
      {(cancel) => (
        <form
          method="post"
          onSubmit={(e) => {
            e.preventDefault()
            if (dirty && !busy && !guarded && check.ok) onSaveEdit(phrase)
          }}
          className="space-y-3"
        >
          <fieldset className="min-w-0 space-y-3" disabled={busy}>
            <label className={labelStyle}>
              Guild display name
              <input
                className={fieldStyle}
                value={draft.display_name ?? ''}
                onChange={(e) =>
                  change({ ...draft, display_name: e.currentTarget.value })
                }
                maxLength={GUILD_DISPLAY_NAME_MAX_LENGTH}
                aria-invalid={!check.ok}
                aria-describedby={id + '-name'}
              />
            </label>
            <p id={id + '-name'} className="text-xs text-secondary-wh40k">
              {check.ok
                ? 'Visible to everyone. Use a public guild name.'
                : check.error}
            </p>
            <div className="space-y-2 rounded-xl border border-(--card-border) p-3">
              <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                <h3 className="font-semibold">Guild connection</h3>
                {guild.has_api_key && (
                  <Button
                    type="button"
                    variant="outline"
                    className="min-h-11 px-2! text-xs"
                    disabled={replace || busy}
                    onClick={() => onValidateKey(guild.guild_code)}
                  >
                    {validatingKey ? 'Checking…' : 'Validate API key'}
                  </Button>
                )}
              </div>
              <p className="text-xs leading-relaxed text-secondary-wh40k">
                Validation checks the saved key. Leave the field blank to keep
                the current setting.
              </p>
              {validationMessage && (
                <p role="status" className="text-sm text-primary-wh40k">
                  {validationMessage}
                </p>
              )}
              <label className={labelStyle}>
                API key
                <input
                  className={fieldStyle}
                  type="password"
                  autoComplete="new-password"
                  spellCheck={false}
                  value={draft.api_key ?? ''}
                  placeholder="New key"
                  onChange={(e) =>
                    change({ ...draft, api_key: e.currentTarget.value })
                  }
                />
              </label>
              <label className={labelStyle}>
                API key owner
                <input
                  className={fieldStyle}
                  autoComplete="off"
                  value={owner}
                  placeholder={guild.api_owner_display || 'Owner name'}
                  onChange={(e) => {
                    setOwner(e.currentTarget.value)
                    change({
                      ...draft,
                      API_Owner: e.currentTarget.value || guild.API_Owner
                    })
                  }}
                />
              </label>
            </div>
            <label
              className="flex min-h-11 cursor-pointer items-center justify-between gap-3 text-sm font-semibold"
              htmlFor={id + '-enabled'}
            >
              Guild enabled
              <Switch
                id={id + '-enabled'}
                checked={draft.enabled}
                disabled={busy}
                onCheckedChange={(enabled) => {
                  change({ ...draft, enabled })
                  setPhrase('')
                }}
              />
            </label>
            {disabling ? (
              <div className="space-y-2 rounded-lg border-l-2 border-(--danger) bg-(--hover-bg) p-3">
                <p className="text-sm">
                  Disabling stops scheduled sync and blocks new members from
                  joining through onboarding. The guild stays in this cluster.
                </p>
                <label className={labelStyle}>
                  Type <b>{DISABLE_GUILD_CONFIRM_PHRASE}</b> to confirm
                  <input
                    className={fieldStyle}
                    autoComplete="off"
                    spellCheck={false}
                    value={phrase}
                    onChange={(e) => setPhrase(e.currentTarget.value)}
                  />
                </label>
              </div>
            ) : (
              <p className="text-xs text-secondary-wh40k">
                Enable this guild to allow scheduled sync and new member
                onboarding.
              </p>
            )}
          </fieldset>
          <GuildFooter
            onCancel={cancel}
            busy={saving}
            disabled={!dirty || busy || !check.ok || guarded}
            label="Save guild changes"
            warning={disabling}
            error={error}
          />
        </form>
      )}
    </GuildDialog>
  )
}

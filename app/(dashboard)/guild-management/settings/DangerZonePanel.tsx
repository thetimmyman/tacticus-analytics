'use client'

import { useState } from 'react'
import { SettingsSection } from './SettingsSection'
import { Button } from '@tacticus/ui-kit'
import { Input } from '@tacticus/ui-kit'
import { Label } from '@tacticus/ui-kit'
import { Switch } from '@tacticus/ui-kit'
import { AlertTriangle, Skull, Slash } from 'lucide-react'
import { useGuildDisplayLabel } from '@/app/lib/hooks/useGuildDisplayLabel'

interface DangerZonePanelProps {
  guildCode: string
  displayName?: string
  enabled: boolean
  onEnabledChange: (value: boolean) => void
  saving: boolean
  deleting: boolean
  canModifyStatus: boolean
  canDeleteGuild: boolean
  onDeleteGuild: () => Promise<void> | void
}

export function DangerZonePanel({
  guildCode,
  displayName,
  enabled,
  onEnabledChange,
  saving,
  deleting,
  canModifyStatus,
  canDeleteGuild,
  onDeleteGuild
}: DangerZonePanelProps) {
  const [confirmationText, setConfirmationText] = useState('')
  const label = useGuildDisplayLabel(displayName ? '' : guildCode)
  const guildDisplayLabel = displayName || label

  const handleDeleteClick = () => {
    if (
      !canDeleteGuild ||
      deleting ||
      saving ||
      !guildDisplayLabel.trim() ||
      confirmationText.trim().toUpperCase() !== guildDisplayLabel.toUpperCase()
    ) {
      return
    }
    onDeleteGuild()
  }

  const matches =
    !!guildDisplayLabel.trim() &&
    confirmationText.trim().toUpperCase() === guildDisplayLabel.toUpperCase()
  return (
    <SettingsSection
      id="danger-zone"
      title="Danger zone"
      icon={Skull}
      tone="danger"
    >
      <div className="scheme-dark flex items-start gap-3 rounded-xl border border-red-600 bg-red-950 p-(--kit-pad)">
        <AlertTriangle
          aria-hidden="true"
          className="mt-0.5 hidden size-5 shrink-0 text-red-200 sm:block"
        />
        <div className="min-w-0 flex-1">
          <h3
            id="disable-guild-analytics-title"
            className="text-base font-semibold text-red-100"
          >
            Guild analytics enabled
          </h3>
          <p className="mt-1 text-sm text-red-200">
            {enabled
              ? 'On. Turn off and save to pause analytics for the guild.'
              : 'Off. Turn on and save to enable analytics for the guild.'}{' '}
            This keeps existing records.
          </p>
          {!canModifyStatus && (
            <p className="mt-2 text-xs text-red-300">
              Only leaders and officers can change this setting.
            </p>
          )}
        </div>
        <Switch
          id="disable-guild-analytics-switch"
          aria-labelledby="disable-guild-analytics-title"
          checked={enabled}
          onCheckedChange={onEnabledChange}
          disabled={deleting || saving || !canModifyStatus}
          className="my-2.5 shrink-0 border border-red-200/80 aria-[checked=false]:bg-slate-700! [&>span]:bg-white! aria-[checked=true]:[&>span]:bg-(--on-accent)! before:absolute before:-inset-y-2.5 before:inset-x-0"
        />
      </div>
      <div className="scheme-dark rounded-xl border border-red-700 bg-black p-(--kit-pad)">
        <h3 className="flex items-center gap-2 text-base font-semibold text-red-100">
          <Slash aria-hidden="true" className="size-4 shrink-0" />
          Delete guild records
        </h3>
        <p className="mt-1 max-w-prose text-sm wrap-anywhere text-red-200">
          This permanently deletes raid logs, player mappings, webhook history
          and settings for <strong>{guildDisplayLabel}</strong>. You can’t undo
          it.
        </p>
        {canDeleteGuild ? (
          <div className="mt-4 max-w-lg space-y-2">
            <Label
              htmlFor="danger-confirm"
              className="text-sm font-semibold text-red-200"
            >
              Type the guild name to confirm
            </Label>
            <Input
              id="danger-confirm"
              value={confirmationText}
              onChange={(event) => setConfirmationText(event.target.value)}
              autoComplete="off"
              autoCapitalize="none"
              spellCheck={false}
              placeholder={guildDisplayLabel}
              className="min-h-11 border-red-500! bg-red-950! text-red-100! placeholder:text-red-200! focus:ring-red-400"
              disabled={saving || deleting}
            />
            <Button
              type="button"
              onClick={handleDeleteClick}
              disabled={saving || deleting || !matches}
              loading={deleting}
              loadingText="Deleting…"
              className="min-h-11 w-full bg-red-700! font-semibold text-red-50! hover:bg-red-800!"
            >
              Delete guild &amp; all data
            </Button>
          </div>
        ) : (
          <p className="mt-3 text-sm font-medium text-red-300">
            Only app admins can authorize data deletion.
          </p>
        )}
      </div>
    </SettingsSection>
  )
}

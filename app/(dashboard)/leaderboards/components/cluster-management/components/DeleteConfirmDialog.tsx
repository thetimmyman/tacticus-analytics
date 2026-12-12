'use client'

import { Button } from '@tacticus/ui-kit'
import { Input } from '@tacticus/ui-kit'
import {
  RadixDialog,
  RadixDialogContent,
  RadixDialogHeader,
  RadixDialogTitle,
  RadixDialogDescription,
  RadixDialogFooter
} from '@tacticus/ui-kit/radix-dialog'
import { formatGuildDisplayLabel } from '@/app/lib/format/guild'

/** The phrase a cluster leader types to disable a guild's syncing. */
export const DISABLE_GUILD_CONFIRM_PHRASE = 'disable this guild'

interface DeleteConfirmDialogProps {
  open: boolean
  guildCode: string | null
  name?: string
  busy?: boolean
  error?: string | null
  confirmText: string
  onOpenChange: (open: boolean) => void
  onConfirmTextChange: (text: string) => void
  onConfirm: () => void
  onCancel: () => void
}

export function DeleteConfirmDialog({
  open,
  guildCode,
  name,
  busy = false,
  error,
  confirmText,
  onOpenChange,
  onConfirmTextChange,
  onConfirm,
  onCancel
}: DeleteConfirmDialogProps) {
  const guildLabel = name || formatGuildDisplayLabel(null, guildCode)

  return (
    <RadixDialog
      open={open}
      onOpenChange={(next) => {
        if (!busy) onOpenChange(next)
      }}
    >
      <RadixDialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-md">
        <RadixDialogHeader>
          <RadixDialogTitle className="text-primary-wh40k">
            Disable guild syncing
          </RadixDialogTitle>
          <RadixDialogDescription className="text-secondary-wh40k">
            Disabling <strong>{guildLabel}</strong> stops scheduled sync and
            prevents new members from joining through onboarding. The guild
            stays in this cluster. You can enable it again from Edit.
            <br />
            <br />
            To take a guild out of the cluster, its leader uses Leave cluster in
            Guild Settings.
            <br />
            <br />
            To confirm, type <strong>{DISABLE_GUILD_CONFIRM_PHRASE}</strong>
          </RadixDialogDescription>
        </RadixDialogHeader>

        <div className="space-y-2 py-1">
          <Input
            aria-label="Confirmation phrase"
            disabled={busy}
            autoComplete="off"
            spellCheck={false}
            value={confirmText}
            onChange={(e) => onConfirmTextChange(e.target.value)}
            placeholder={DISABLE_GUILD_CONFIRM_PHRASE}
            className="min-h-11 w-full"
          />
          {error && (
            <p role="alert" className="text-sm text-primary-wh40k">
              {error}
            </p>
          )}
        </div>

        <RadixDialogFooter className="[&>button]:min-h-11">
          <Button variant="outline" disabled={busy} onClick={onCancel}>
            Cancel
          </Button>
          <Button
            variant="danger"
            onClick={onConfirm}
            disabled={busy || confirmText !== DISABLE_GUILD_CONFIRM_PHRASE}
          >
            Disable Guild
          </Button>
        </RadixDialogFooter>
      </RadixDialogContent>
    </RadixDialog>
  )
}

'use client'

import { useCallback, useState } from 'react'
import InlineWebhookManager from '../../InlineWebhookManager'
import { GuildDialog } from './GuildDialog'

function useFlags() {
  const [flags, setFlags] = useState<Record<string, boolean>>({})
  const update = useCallback((key: string, value: boolean) => {
    setFlags((previous) =>
      Boolean(previous[key]) === value
        ? previous
        : { ...previous, [key]: value }
    )
  }, [])
  return [Object.values(flags).some(Boolean), update] as const
}

export function GuildWebhookDialog({
  guildCode,
  guildName,
  onClose,
  showProactiveTokenManagement
}: {
  guildCode: string
  guildName: string
  onClose: () => void
  showProactiveTokenManagement: boolean
}) {
  const [dirty, mark] = useFlags()
  const [busy, lock] = useFlags()
  return (
    <GuildDialog
      title={guildName + ' webhooks'}
      busy={busy}
      dirty={dirty}
      onCancel={onClose}
    >
      {() => (
        <div id={'guild-webhooks-' + guildCode}>
          <InlineWebhookManager
            guildCode={guildCode}
            guildName={guildName}
            showProactiveTokenManagement={showProactiveTokenManagement}
            onDraftChange={mark}
            onBusyChange={lock}
          />
        </div>
      )}
    </GuildDialog>
  )
}

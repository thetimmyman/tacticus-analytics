import { useState } from 'react'
import type { GuildSettingsRecord } from '@/app/lib/services/guild-settings-service'
import { isGuildUuid } from '@/app/lib/format/guild'
import { ModalShell } from '@/app/components/ui/ModalShell'
import ClusterCreationWizard from '@/app/(dashboard)/clusters/create/ClusterCreationWizard'
import GuildJoinFlow from '@/app/components/clusters/GuildJoinFlow'

interface ClusterSettingsDialogsProps {
  guild: GuildSettingsRecord
  showCreate: boolean
  showJoin: boolean
  onCloseCreate: () => void
  onCloseJoin: () => void
  onClusterCreated: (created: Record<string, unknown>) => void
}

export function ClusterSettingsDialogs({
  guild,
  showCreate,
  showJoin,
  onCloseCreate,
  onCloseJoin,
  onClusterCreated
}: ClusterSettingsDialogsProps) {
  const [busy, setBusy] = useState(false)
  return (
    <>
      {showCreate && (
        <ModalShell
          titleId="create-cluster-heading"
          size="xl"
          closeOnBackdropClick={false}
          onClose={busy ? undefined : onCloseCreate}
        >
          <h2 id="create-cluster-heading" className="text-lg font-semibold">
            Create new cluster
          </h2>
          <ClusterCreationWizard
            onBusyChange={setBusy}
            onClusterCreated={onClusterCreated}
            onCancel={onCloseCreate}
          />
        </ModalShell>
      )}

      {showJoin && (
        <ModalShell
          titleId="join-cluster-heading"
          size="lg"
          closeOnBackdropClick={false}
          onClose={busy ? undefined : onCloseJoin}
        >
          <h2 id="join-cluster-heading" className="text-lg font-semibold">
            Join existing cluster
          </h2>
          <GuildJoinFlow
            onBusyChange={setBusy}
            initialGuild={{
              guildCode:
                guild.guild_tag ||
                (!isGuildUuid(guild.guild_code) ? guild.guild_code : ''),
              displayName: guild.display_name,
              tagline: guild.tagline ?? '',
              description: guild.description ?? '',
              logoUrl: guild.logo_url ?? ''
            }}
            onJoinSuccess={() => {
              onCloseJoin()
              window.location.reload()
            }}
            onCancel={onCloseJoin}
          />
        </ModalShell>
      )}
    </>
  )
}

'use client'

import { useId, useState } from 'react'
import { Button, PageHeader, SegmentedToggle } from '@tacticus/ui-kit'
import { Plus } from 'lucide-react'
import { ModalShell } from '@/app/components/ui/ModalShell'
import { isClusterLeaderRole } from '@/app/lib/auth/role-predicates'
import { formatGuildDisplayLabel } from '@/app/lib/format/guild'
import ClusterIdentityManager from '../ClusterIdentityManager'
import UnifiedWebhookManager from '../UnifiedWebhookManager'
import InlineWebhookManager from '../InlineWebhookManager'
import { useClusterData } from './hooks/useClusterData'
import { useGuildActions } from './hooks/useGuildActions'
import { useDiscordInvites } from './hooks/useDiscordInvites'
import {
  AddGuildForm,
  DeleteConfirmDialog,
  GuildTable,
  DiscordBotSection
} from './components'
import { primaryStyle } from './components/GuildDialog'
import { GuildEditor } from './components/GuildEditor'
import type { ClusterManagementProps } from './types'

const sections = [
  { value: 'guilds', label: 'Guilds' },
  { value: 'identity', label: 'Identity' },
  { value: 'discord', label: 'Discord' },
  { value: 'webhooks', label: 'Webhooks' }
] as const
type Section = (typeof sections)[number]['value']

export default function ClusterManagement(props: ClusterManagementProps) {
  if (!props.clusterCode || !isClusterLeaderRole(props.userRole)) {
    return (
      <p role="alert" className="text-sm text-primary-wh40k">
        Cluster management requires a cluster leader.
      </p>
    )
  }
  return (
    <Directory
      key={props.clusterCode}
      {...props}
      clusterCode={props.clusterCode}
    />
  )
}

function Directory({
  userGuildCode,
  clusterCode,
  initialTab
}: ClusterManagementProps & { clusterCode: string }) {
  const id = useId()
  const first =
    sections.find((item) => item.value === initialTab)?.value ?? 'guilds'
  const [section, setSection] = useState<Section>(first)
  const [opened, setOpened] = useState<Section[]>([first])
  const [expandedWebhooks, setExpandedWebhooks] = useState<string | null>(null)
  const data = useClusterData({ clusterCode })
  const {
    guilds,
    loading,
    clusterId,
    currentUserDisplayName,
    fetchGuilds,
    setGuilds,
    fetchDiscordLinks
  } = data
  const edit = useGuildActions({
    clusterCode,
    clusterId,
    guilds,
    currentUserDisplayName,
    setGuilds,
    fetchGuilds
  })
  const invitations = useDiscordInvites({ fetchDiscordLinks })
  const target = guilds.find((g) => g.guild_code === edit.guildToDelete)
  const original = guilds.find((g) => g.guild_code === edit.editingGuild)
  const webhooks = guilds.find((g) => g.guild_code === expandedWebhooks)
  function cancelDisable() {
    if (edit.disabling) return
    edit.setDeleteConfirmOpen(false)
    edit.setGuildToDelete(null)
    edit.setDeleteConfirmText('')
  }
  function navigate(value: Section) {
    setSection(value)
    setOpened((previous) =>
      previous.includes(value) ? previous : [...previous, value]
    )
  }
  const clusterFailed = data.clusterLoadFailed && (
    <div
      role="alert"
      className="flex flex-wrap items-center justify-between gap-2 text-sm text-primary-wh40k"
    >
      Webhook settings are unavailable.
      <Button
        type="button"
        variant="outline"
        className="min-h-11"
        onClick={data.fetchClusterId}
      >
        Retry settings
      </Button>
    </div>
  )
  return (
    <div className="min-w-0 space-y-(--kit-gap)">
      <PageHeader
        title="Cluster Management"
        actions={
          section === 'guilds' && (
            <Button
              type="button"
              className={primaryStyle + ' gap-1.5 max-sm:w-full'}
              aria-haspopup="dialog"
              onClick={() => edit.setAddingGuild(true)}
            >
              <Plus aria-hidden className="size-4" />
              Add guild
            </Button>
          )
        }
      />
      <SegmentedToggle<Section>
        idPrefix={id}
        semantics="tab"
        label="Cluster management sections"
        options={sections.map((item) => ({
          ...item,
          controls: id + '-' + item.value + '-panel'
        }))}
        value={section}
        onChange={navigate}
        className="w-full sm:w-auto [&>button]:min-h-11 [&>button]:px-1 [&>button]:text-xs sm:[&>button]:px-4 sm:[&>button]:text-sm"
      />
      {sections.map(({ value }) => (
        <div
          role="tabpanel"
          key={value}
          aria-labelledby={id + '-' + value}
          id={id + '-' + value + '-panel'}
          hidden={section !== value}
        >
          {opened.includes(value) &&
            (value === 'guilds' ? (
              <div className="min-w-0 space-y-(--kit-gap)">
                {data.guildLoadFailed && (
                  <div
                    role="alert"
                    className="flex flex-wrap items-center justify-between gap-2 text-sm text-primary-wh40k"
                  >
                    {guilds.length
                      ? 'Couldn’t refresh the directory. Showing the last loaded guilds.'
                      : 'Couldn’t load the guild directory.'}
                    <Button
                      type="button"
                      className="min-h-11"
                      variant="outline"
                      onClick={fetchGuilds}
                    >
                      Retry guilds
                    </Button>
                  </div>
                )}
                {clusterFailed}
                {loading && (
                  <p
                    role="status"
                    className="py-3 text-sm text-secondary-wh40k"
                  >
                    {guilds.length ? 'Refreshing guilds…' : 'Loading guilds…'}
                  </p>
                )}
                {((!loading && !data.guildLoadFailed) || guilds.length > 0) && (
                  <GuildTable
                    guilds={guilds}
                    userGuildCode={userGuildCode}
                    clusterId={clusterId}
                    expandedWebhooks={expandedWebhooks}
                    onEdit={edit.handleEdit}
                    onDelete={edit.handleDelete}
                    onToggleWebhooks={setExpandedWebhooks}
                    getApiKeyStatus={edit.getApiKeyStatus}
                  />
                )}
              </div>
            ) : value === 'identity' ? (
              <ClusterIdentityManager clusterCode={clusterCode} isAdmin />
            ) : value === 'discord' ? (
              <DiscordBotSection
                clusterCode={clusterCode}
                discordLinks={data.discordLinks}
                discordLinksLoading={data.discordLinksLoading}
                discordLinksError={data.discordLinksError}
                clusterInvites={data.clusterInvites}
                copiedInvite={invitations.copiedInvite}
                copyFailure={invitations.copyFailure}
                inviteError={invitations.inviteError}
                onClearFeedback={invitations.clearInviteFeedback}
                generatingInviteFor={invitations.generatingInviteFor}
                inviteSuccessMessage={invitations.inviteSuccessMessage}
                deletingInviteId={invitations.deletingInviteId}
                onRefresh={fetchDiscordLinks}
                onGenerateInvite={invitations.handleGenerateInvite}
                onCopyInvite={invitations.handleCopyInvite}
                onDeleteInvite={invitations.handleDeleteInvite}
              />
            ) : clusterId ? (
              <UnifiedWebhookManager
                clusterId={clusterId}
                clusterCode={clusterCode}
                guildCode={userGuildCode ?? null}
                userRole="leader"
              />
            ) : (
              clusterFailed || (
                <p role="status" className="py-3 text-sm text-secondary-wh40k">
                  Loading webhook settings…
                </p>
              )
            ))}
        </div>
      ))}
      {original && edit.editedGuild && (
        <GuildEditor
          key={original.guild_code}
          guild={original}
          editedGuild={edit.editedGuild}
          onEditedGuildChange={edit.setEditedGuild}
          saving={edit.saving}
          validatingKey={edit.validatingKey}
          onValidateKey={edit.validateApiKey}
          onSaveEdit={edit.handleSaveEdit}
          onCancelEdit={edit.handleCancelEdit}
          error={edit.editError}
          validationMessage={edit.validationMessage}
        />
      )}
      {webhooks && clusterId && (
        <ModalShell
          size="lg"
          titleId={id + '-delivery'}
          onClose={() => setExpandedWebhooks(null)}
          closeOnBackdropClick={false}
          contentClassName="bg-(--dropdown-bg-solid)! p-3! sm:p-4!"
        >
          <h2
            id={id + '-delivery'}
            className="flex min-h-10 items-center text-lg font-bold wrap-anywhere"
          >
            {formatGuildDisplayLabel(webhooks)} webhooks
          </h2>
          <div id={'guild-webhooks-' + webhooks.guild_code}>
            <InlineWebhookManager
              guildCode={webhooks.guild_code}
              guildName={formatGuildDisplayLabel(webhooks)}
              clusterId={clusterId}
              compact={false}
            />
          </div>
        </ModalShell>
      )}
      {edit.addingGuild && (
        <AddGuildForm
          newGuild={edit.newGuild}
          addingGuildPending={edit.addingGuildPending}
          claimMode={edit.claimMode}
          claimGuildInfo={edit.claimGuildInfo}
          checkingGuild={edit.checkingGuild}
          feedback={edit.guildFeedback}
          onNewGuildChange={edit.setNewGuild}
          onCheckGuild={edit.checkGuildExists}
          onCancel={edit.cancelAdding}
          onSubmit={edit.handleAddGuild}
        />
      )}
      <DeleteConfirmDialog
        open={edit.deleteConfirmOpen}
        guildCode={edit.guildToDelete}
        name={target ? formatGuildDisplayLabel(target) : undefined}
        error={edit.disableError}
        busy={edit.disabling}
        confirmText={edit.deleteConfirmText}
        onOpenChange={(open) => {
          if (!open) cancelDisable()
        }}
        onConfirmTextChange={edit.setDeleteConfirmText}
        onConfirm={edit.handleDeleteConfirmed}
        onCancel={cancelDisable}
      />
    </div>
  )
}

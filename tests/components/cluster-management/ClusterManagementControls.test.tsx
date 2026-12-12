import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { GuildEditor } from '@/app/(dashboard)/leaderboards/components/cluster-management/components/GuildEditor'
import { DiscordBotSection } from '@/app/(dashboard)/leaderboards/components/cluster-management/components/DiscordBotSection'
import { GuildTable } from '@/app/(dashboard)/leaderboards/components/cluster-management/components/GuildTable'
import ClusterManagement from '@/app/(dashboard)/leaderboards/components/cluster-management/ClusterManagement'
import type { Guild } from '@/app/(dashboard)/leaderboards/components/cluster-management/types'

// Fixtures are synthetic; never use real guild codes or names.

vi.mock(
  '@/app/(dashboard)/leaderboards/components/InlineWebhookManager',
  () => ({
    default: () => <div>webhook manager</div>
  })
)

vi.mock(
  '@/app/(dashboard)/leaderboards/components/cluster-management/hooks/useClusterData',
  () => ({
    useClusterData: () => ({
      guilds: [],
      loading: false,
      clusterId: 'CLU1',
      currentUserDisplayName: null,
      discordLinks: [],
      discordLinksLoading: false,
      discordLinksError: null,
      clusterInvites: [],
      setGuilds: vi.fn(),
      fetchGuilds: vi.fn(),
      fetchDiscordLinks: vi.fn(),
      setDiscordLinksError: vi.fn()
    })
  })
)

vi.mock(
  '@/app/(dashboard)/leaderboards/components/cluster-management/hooks/useGuildActions',
  () => ({
    useGuildActions: () => ({
      editingGuild: null,
      editedGuild: null,
      addingGuild: false,
      newGuild: {},
      addingGuildPending: false,
      validatingKey: null,
      deleteConfirmOpen: false,
      guildToDelete: null,
      deleteConfirmText: '',
      setEditingGuild: vi.fn(),
      setEditedGuild: vi.fn(),
      setAddingGuild: vi.fn(),
      setNewGuild: vi.fn(),
      setDeleteConfirmOpen: vi.fn(),
      setGuildToDelete: vi.fn(),
      setDeleteConfirmText: vi.fn(),
      handleEdit: vi.fn(),
      handleCancelEdit: vi.fn(),
      handleSaveEdit: vi.fn(),
      handleDelete: vi.fn(),
      handleDeleteConfirmed: vi.fn(),
      handleAddGuild: vi.fn(),
      checkGuildExists: vi.fn(),
      resetClaimMode: vi.fn(),
      claimMode: false,
      claimGuildInfo: null,
      checkingGuild: false,
      validateApiKey: vi.fn(),
      getApiKeyStatus: () => ({ text: '', color: '' })
    })
  })
)

vi.mock(
  '@/app/(dashboard)/leaderboards/components/cluster-management/hooks/useDiscordInvites',
  () => ({
    useDiscordInvites: () => ({
      copiedInvite: null,
      generatingInviteFor: null,
      inviteSuccessMessage: null,
      deletingInviteId: null,
      handleCopyInvite: vi.fn(),
      handleGenerateInvite: vi.fn(),
      handleDeleteInvite: vi.fn()
    })
  })
)

vi.mock(
  '@/app/(dashboard)/leaderboards/components/cluster-management/components',
  () => ({
    AddGuildForm: () => null,
    DeleteConfirmDialog: () => null,
    GuildTable: () => null,
    DiscordBotSection: () => null
  })
)

vi.mock(
  '@/app/(dashboard)/leaderboards/components/ClusterIdentityManager',
  () => ({ default: () => null })
)
vi.mock(
  '@/app/(dashboard)/leaderboards/components/UnifiedWebhookManager',
  () => ({ default: () => null })
)

const guild: Guild = {
  guild_code: 'TEST1',
  guild_tag: 'TEST1',
  display_name: 'Example Guild',
  has_api_key: true,
  API_Owner: 'Example Leader',
  enabled: true,
  GR_Ranking: 1,
  GW_Ranking: 2,
  token_offender_threshold: 10,
  token_abuser_threshold: 15,
  cluster_code: 'CLU'
}

const commonProps = {
  guild,
  isEditing: false,
  editedGuild: null as Guild | null,
  validatingKey: null,
  expandedWebhooks: null as string | null,
  onEdit: vi.fn(),
  onCancelEdit: vi.fn(),
  onSaveEdit: vi.fn(),
  onDelete: vi.fn(),
  onValidateKey: vi.fn(),
  onToggleWebhooks: vi.fn(),
  onEditedGuildChange: vi.fn(),
  getApiKeyStatus: () => ({ text: 'Not set', color: '' })
}

const clusterInvite = {
  id: 1,
  inviteCode: 'CLUSTER-INV',
  createdAt: null,
  expiresAt: null,
  maxUses: 10,
  currentUses: 0,
  isActive: true
}

const guildInvite = {
  id: 2,
  inviteCode: 'GUILD-INV',
  createdAt: null,
  expiresAt: null,
  maxUses: 5,
  currentUses: 1,
  isActive: true
}

describe('cluster management labelled controls', () => {
  it('labels the shared editor and masks the replacement field', () => {
    render(<GuildEditor {...commonProps} editedGuild={guild} />)
    expect(screen.getByLabelText('API key')).toHaveAttribute('type', 'password')
    expect(screen.getByLabelText('API key owner')).toBeTruthy()
    expect(screen.getByRole('switch', { name: 'Guild enabled' })).toBeChecked()
    for (const name of [
      'Save guild changes',
      'Cancel editing',
      'Validate API key'
    ])
      expect(screen.getByRole('button', { name })).toBeTruthy()
  })
  it('labels every table and card action and exposes the active webhook panel once', () => {
    render(
      <GuildTable
        {...commonProps}
        guilds={[guild]}
        clusterId="CLU1"
        expandedWebhooks="TEST1"
      />
    )
    const controls = screen.getAllByRole('button', {
      name: 'Manage webhooks for Example Guild'
    })
    expect(controls).toHaveLength(2)
    for (const toggle of controls) {
      expect(toggle).toHaveAttribute('aria-expanded', 'true')
      expect(toggle).toHaveAttribute('aria-controls', 'guild-webhooks-TEST1')
    }
    expect(
      screen.getAllByRole('button', { name: 'Edit Example Guild' })
    ).toHaveLength(2)
    expect(
      screen.getAllByRole('button', { name: 'Disable Example Guild' })
    ).toHaveLength(2)
  })
  it('DiscordBotSection labels its icon-only copy and disable invite buttons', () => {
    render(
      <DiscordBotSection
        clusterCode="TEST"
        discordLinks={[
          {
            guildCode: 'TEST1',
            displayName: 'Example Guild',
            discordLink: null,
            invites: [guildInvite]
          }
        ]}
        discordLinksLoading={false}
        discordLinksError={null}
        clusterInvites={[clusterInvite]}
        copiedInvite={null}
        generatingInviteFor={null}
        inviteSuccessMessage={null}
        deletingInviteId={null}
        onRefresh={vi.fn()}
        onGenerateInvite={vi.fn()}
        onCopyInvite={vi.fn()}
        onDeleteInvite={vi.fn()}
      />
    )

    expect(
      screen.getByRole('button', { name: 'Copy invite CLUSTER-INV' })
    ).toBeTruthy()
    expect(
      screen.getByRole('button', { name: 'Disable invite CLUSTER-INV' })
    ).toBeTruthy()
    // Both the table and the mobile card chrome render the guild invite.
    expect(
      screen.getAllByRole('button', { name: 'Copy invite GUILD-INV' })
    ).toHaveLength(2)
    expect(
      screen.getAllByRole('button', { name: 'Disable invite GUILD-INV' })
    ).toHaveLength(2)
  })

  it('connects the webhooks tab to the section and announces its selection', () => {
    render(
      <ClusterManagement
        userRole="leader"
        userGuildCode="TEST1"
        clusterCode="TEST"
      />
    )
    const toggle = screen.getByRole('tab', { name: 'Webhooks' })
    expect(toggle).toHaveAttribute('aria-selected', 'false')
    const panel = document.getElementById(toggle.getAttribute('aria-controls')!)
    expect(panel).not.toBeVisible()
    fireEvent.click(toggle)
    expect(toggle).toHaveAttribute('aria-selected', 'true')
    expect(panel).toBeVisible()
    expect(panel).toHaveAttribute('aria-labelledby', toggle.id)
  })
})

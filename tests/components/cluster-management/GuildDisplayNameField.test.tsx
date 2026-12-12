import { describe, it, expect, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { GuildEditor } from '@/app/(dashboard)/leaderboards/components/cluster-management/components/GuildEditor'
import type { Guild } from '@/app/(dashboard)/leaderboards/components/cluster-management/types'
import { GUILD_DISPLAY_NAME_MAX_LENGTH } from '@/app/lib/validation/guild-display-name'

// Fixtures are synthetic; never use real guild codes or names.

const guild: Guild = {
  guild_code: 'GUILD1',
  guild_tag: 'GUILD1',
  display_name: 'Old Name',
  has_api_key: false,
  API_Owner: null,
  enabled: true,
  GR_Ranking: null,
  GW_Ranking: null,
  token_offender_threshold: null,
  token_abuser_threshold: null,
  cluster_code: 'CLU'
}

const commonProps = {
  guild,
  isEditing: true,
  editedGuild: guild,
  validatingKey: null,
  expandedWebhooks: null,
  onEdit: vi.fn(),
  onCancelEdit: vi.fn(),
  onSaveEdit: vi.fn(),
  onDelete: vi.fn(),
  onValidateKey: vi.fn(),
  onToggleWebhooks: vi.fn(),
  getApiKeyStatus: () => ({ text: 'Not set', color: '' })
}

describe('guild display name field in edit mode', () => {
  it('keeps the name, length limit and update behavior in the shared editor', () => {
    const onEditedGuildChange = vi.fn()
    render(
      <GuildEditor {...commonProps} onEditedGuildChange={onEditedGuildChange} />
    )
    const input = screen.getByLabelText('Guild display name')
    expect(input).toHaveValue('Old Name')
    expect(input).toHaveAttribute(
      'maxLength',
      String(GUILD_DISPLAY_NAME_MAX_LENGTH)
    )
    fireEvent.change(input, { target: { value: 'New Name' } })
    expect(onEditedGuildChange).toHaveBeenCalledWith(
      expect.objectContaining({ display_name: 'New Name' })
    )
  })

  it('does not submit a private address as a public name', () => {
    render(
      <GuildEditor
        {...commonProps}
        editedGuild={{ ...guild, display_name: 'example@example.org' }}
        onEditedGuildChange={vi.fn()}
      />
    )
    expect(screen.getByLabelText('Guild display name')).toHaveAttribute(
      'aria-invalid',
      'true'
    )
    expect(
      screen.getByRole('button', { name: 'Save guild changes' })
    ).toBeDisabled()
  })
})

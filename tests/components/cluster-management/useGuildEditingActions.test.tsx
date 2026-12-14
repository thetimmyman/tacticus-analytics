import { describe, it, expect, vi, beforeEach } from 'vitest'
import { act, renderHook } from '@testing-library/react'
import { useGuildEditingActions } from '@/app/(dashboard)/leaderboards/components/cluster-management/hooks/useGuildEditingActions'
import type { Guild } from '@/app/(dashboard)/leaderboards/components/cluster-management/types'

// Fixtures are synthetic; never use real guild codes, names or emails.

const mockFrom = vi.hoisted(() => vi.fn())
const updates = vi.hoisted(
  () => [] as Array<{ table: string; payload: Record<string, unknown> }>
)
const updateResult = vi.hoisted(() => ({
  current: {
    data: [{ guild_code: 'GUILD1' }] as unknown[] | null,
    error: null as unknown
  }
}))

vi.mock('@/app/lib/db/client', () => ({
  dbClient: () => ({ from: mockFrom })
}))

const baseGuild: Guild = {
  guild_code: 'GUILD1',
  guild_tag: 'GUILD1',
  display_name: 'Old Name',
  has_api_key: false,
  API_Owner: null,
  enabled: true,
  GR_Ranking: null,
  GW_Ranking: null,
  token_offender_threshold: 3,
  token_abuser_threshold: 5,
  cluster_code: 'CLU'
}

function setup() {
  const toast = { success: vi.fn(), error: vi.fn(), warning: vi.fn() }
  const fetchGuilds = vi.fn().mockResolvedValue(undefined)
  const { result } = renderHook(() =>
    useGuildEditingActions({
      guilds: [baseGuild],
      currentUserDisplayName: null,
      setGuilds: vi.fn(),
      fetchGuilds,
      toast
    })
  )
  return { result, toast, fetchGuilds }
}

async function editAndSave(
  result: ReturnType<typeof setup>['result'],
  displayName: string | null
) {
  act(() => result.current.handleEdit(baseGuild))
  act(() =>
    result.current.setEditedGuild({ ...baseGuild, display_name: displayName })
  )
  await act(async () => {
    await result.current.handleSaveEdit()
  })
}

describe('useGuildEditingActions display name editing', () => {
  beforeEach(() => {
    updates.length = 0
    updateResult.current = { data: [{ guild_code: 'GUILD1' }], error: null }
    mockFrom.mockImplementation((table: string) => ({
      update: (payload: Record<string, unknown>) => {
        updates.push({ table, payload })
        const chain = {
          eq: () => chain,
          select: () => Promise.resolve(updateResult.current)
        }
        return chain
      }
    }))
  })

  it('saves the trimmed display name with the other guild fields', async () => {
    const { result, toast, fetchGuilds } = setup()
    await editAndSave(result, '  New Name  ')

    expect(updates).toEqual([
      {
        table: 'guild_config',
        payload: expect.objectContaining({
          display_name: 'New Name',
          enabled: true,
          token_offender_threshold: 3,
          token_abuser_threshold: 5
        })
      }
    ])
    expect(toast.success).toHaveBeenCalledWith(
      expect.stringContaining('New Name')
    )
    expect(fetchGuilds).toHaveBeenCalled()
    expect(result.current.editingGuild).toBeNull()
  })

  it('refuses an email address without writing and stays in edit mode', async () => {
    const { result, toast } = setup()
    await editAndSave(result, 'leader.one@example.com')

    expect(updates).toEqual([])
    expect(toast.error).toHaveBeenCalledWith(expect.stringMatching(/email/i))
    expect(result.current.editingGuild).toBe('GUILD1')
  })

  it('refuses an empty display name without writing', async () => {
    const { result, toast } = setup()
    await editAndSave(result, '   ')

    expect(updates).toEqual([])
    expect(toast.error).toHaveBeenCalled()
  })

  it('reports an error when the update matched no row the caller may edit', async () => {
    updateResult.current = { data: [], error: null }
    const { result, toast } = setup()
    await editAndSave(result, 'New Name')

    expect(toast.success).not.toHaveBeenCalled()
    expect(toast.error).toHaveBeenCalledWith(
      expect.stringMatching(/permission/i)
    )
    expect(result.current.editingGuild).toBe('GUILD1')
  })

  it('keeps a refused disable request in the dialog and never claims success', async () => {
    updateResult.current = { data: [], error: null }
    const { result, toast, fetchGuilds } = setup()
    act(() => result.current.handleDelete(baseGuild.guild_code))
    act(() => result.current.setDeleteConfirmText('disable this guild'))
    await act(async () => {
      await result.current.handleDeleteConfirmed()
    })
    expect(toast.success).not.toHaveBeenCalled()
    expect(result.current.deleteConfirmOpen).toBe(true)
    expect(result.current.disableError).toMatch(/permission/i)
    expect(fetchGuilds).not.toHaveBeenCalled()
  })
  it('guards disabling from the edit switch with the same exact confirmation', async () => {
    const { result } = setup()
    act(() => result.current.handleEdit(baseGuild))
    act(() => result.current.setEditedGuild({ ...baseGuild, enabled: false }))
    await act(async () => {
      await result.current.handleSaveEdit()
    })
    expect(updates).toHaveLength(0)
    await act(async () => {
      await result.current.handleSaveEdit('disable this guild')
    })
    expect(updates).toHaveLength(1)
  })
  it('retains the draft and reports a partial save if the key was accepted before settings failed', async () => {
    updateResult.current = { data: [], error: null }
    const { result, toast } = setup()
    const request = vi.fn().mockResolvedValue(Response.json({ success: true }))
    vi.stubGlobal('fetch', request)
    try {
      act(() => result.current.handleEdit(baseGuild))
      act(() =>
        result.current.setEditedGuild({
          ...baseGuild,
          display_name: 'New Name',
          api_key: 'example'
        })
      )
      await act(async () => {
        await result.current.handleSaveEdit()
      })
      expect(result.current.editedGuild?.api_key).toBeFalsy()
      expect(result.current.editedGuild?.display_name).toBe('New Name')
      expect(result.current.editError).toMatch(/key.*saved/i)
      expect(toast.success).not.toHaveBeenCalled()
      updateResult.current = { data: [{ guild_code: 'GUILD1' }], error: null }
      await act(async () => {
        await result.current.handleSaveEdit()
      })
      expect(request).toHaveBeenCalledTimes(1)
      expect(toast.success).toHaveBeenCalledTimes(1)
    } finally {
      vi.unstubAllGlobals()
    }
  })
})

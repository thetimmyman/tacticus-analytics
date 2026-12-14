import { useGuildManualSync } from '@/app/(dashboard)/guild-management/settings/useGuildManualSync'
import { describe, it, expect, afterEach, vi } from 'vitest'
import { renderHook, act } from '@testing-library/react'
import { exampleSettings } from '../../../.storybook/fixtures/guild-settings'
import {
  loadDraft,
  changedSections,
  saveInput
} from '@/app/(dashboard)/guild-management/settings/settings-draft'
import { useGuildApiKey } from '@/app/(dashboard)/guild-management/settings/useGuildApiKey'

const toast = { info: vi.fn(), success: vi.fn(), error: vi.fn() }
vi.mock('@/app/hooks/useToast', () => ({ useToast: () => ({ toast }) }))
afterEach(() => {
  vi.unstubAllGlobals()
  vi.clearAllMocks()
})

describe('Guild changes', () => {
  it('returns a clean draft and only flags the areas that have changed', () => {
    const saved = exampleSettings()
    const draft = loadDraft(saved)
    expect(changedSections(saved, draft)).toEqual([])
    expect(
      changedSections(saved, { ...draft, tagline: 'Example', enabled: false })
    ).toEqual(['identity', 'danger'])
    expect(changedSections(saved, { ...draft, obfuscation: 25 })).toEqual([
      'privacy'
    ])
    expect(
      changedSections(saved, { ...draft, website: 'https://example.com' })
    ).toEqual(['identity'])
    expect(saveInput(saved, { ...draft, tagline: '' })).toMatchObject({
      guildCode: 'EXAMPLE',
      tagline: null,
      primaryAssignmentTokens: 2,
      secondaryAssignmentTokens: 1,
      themePreset: 'default',
      socialLinks: { website: null, discord: null, twitter: null }
    })
  })
  it('compares privacy options as a set without sorting the saved or edited lists in place', () => {
    const config = exampleSettings()
    config.explore_privacy_mode = ['obfuscate_values', 'hide_primes']
    const original = [...config.explore_privacy_mode]
    const draft = loadDraft(config)
    const updated = { ...draft, privacy: [...draft.privacy].reverse() }
    const before = [...updated.privacy]
    expect(changedSections(config, updated)).toEqual([])
    expect(config.explore_privacy_mode).toEqual(original)
    expect(updated.privacy).toEqual(before)
  })
})

describe('Guild connection feedback', () => {
  it('uses the stored date and owner and does not present a new value as already checked', () => {
    const config = exampleSettings()
    const { result } = renderHook(() =>
      useGuildApiKey({
        config,
        setConfig: vi.fn(),
        currentUserDisplayName: 'Example Cedar',
        formatDateTime: () => 'Earlier'
      })
    )
    expect(result.current.apiKeyLastUpdatedBy).toBe('Example Atlas')
    expect(result.current.apiKeyLastValidatedLabel).toBe('Earlier')
    act(() => result.current.setApiKey('example draft'))
    expect(result.current.validationStatus).toBeNull()
  })
  it('keeps a validation preview separate from the stored connection and clears it when the draft changes', async () => {
    const setConfig = vi.fn()
    const config = {
      ...exampleSettings(),
      api_key_is_valid: null,
      hasEncryptedApiKey: false
    }
    const request = vi.fn().mockResolvedValue(Response.json({ success: true }))
    vi.stubGlobal('fetch', request)
    const { result } = renderHook(() =>
      useGuildApiKey({
        config,
        setConfig,
        currentUserDisplayName: 'Example Cedar',
        formatDateTime: () => 'Earlier'
      })
    )
    act(() => result.current.setApiKey('example draft'))
    await act(async () => {
      await result.current.handleValidateApiKey()
    })
    expect(result.current.validationStatus).toBe('valid')
    expect(result.current.hasStoredApiKey).toBe(false)
    expect(request).toHaveBeenCalledTimes(1)
    expect(setConfig).not.toHaveBeenCalled()
    act(() => result.current.setApiKey('changed example'))
    expect(result.current.validationStatus).toBeNull()
    expect(result.current.validationMessage).toBeNull()
  })
})

describe('Sync feedback', () => {
  it.each([
    [202, { success: true, skipped: 'sync_in_progress' }],
    [200, { success: false }],
    [200, { success: true, partial: true }]
  ] as const)(
    'keeps the last success unchanged when a request returns %s %o',
    async (status, data) => {
      const setConfig = vi.fn()
      const time = '2025-01-01T12:00:00.000Z'
      vi.stubGlobal(
        'fetch',
        vi.fn().mockResolvedValue(Response.json(data, { status }))
      )
      const { result } = renderHook(() =>
        useGuildManualSync('EXAMPLE', setConfig, time, vi.fn())
      )
      await act(async () => result.current.handleManualSync())
      expect(result.current.lastSyncTime?.toISOString()).toBe(time)
      expect(setConfig).not.toHaveBeenCalled()
      expect(toast.success).not.toHaveBeenCalled()
      expect(status === 202 ? toast.info : toast.error).toHaveBeenCalled()
    }
  )
  it('shows the completed run and enforces the cooldown when sync succeeds', async () => {
    const setConfig = vi.fn()
    const time = '2025-01-01T12:00:00.000Z'
    const request = vi
      .fn()
      .mockResolvedValue(
        Response.json({ success: true, timestamp: time, battles_synced: 8 })
      )
    vi.stubGlobal('fetch', request)
    const { result } = renderHook(() =>
      useGuildManualSync('EXAMPLE', setConfig, null, vi.fn())
    )
    await act(async () => result.current.handleManualSync())
    expect(result.current.lastSyncTime?.toISOString()).toBe(time)
    expect(result.current.syncCooldown).toBe(true)
    await act(async () => result.current.handleManualSync())
    expect(request).toHaveBeenCalledTimes(1)
    expect(toast.success).toHaveBeenCalledWith(
      'Sync complete',
      'Synced 8 battles.'
    )
  })
})

import { act } from 'react'
import { hydrateRoot, type Root } from 'react-dom/client'
import { renderToString } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('next/image', () => ({
  default: ({
    src,
    alt,
    className
  }: {
    src: string
    alt: string
    className?: string
  }) => <img src={src} alt={alt} className={className} />
}))

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
  usePathname: () => '/onboarding/dashboard',
  useSearchParams: () => new URLSearchParams()
}))

vi.mock('next/link', () => ({
  default: ({
    children,
    href,
    className
  }: {
    children: React.ReactNode
    href: string
    className?: string
  }) => (
    <a href={href} className={className}>
      {children}
    </a>
  )
}))

vi.mock('@/app/hooks/useToast', () => ({
  useToast: () => ({ toast: vi.fn() })
}))

vi.mock('@/app/hooks/useMetaTeams', () => ({
  useMetaTeams: () => ({ metaTeams: [], loading: false })
}))

vi.mock('@/app/hooks/useCanEditMember', () => ({
  useCanEditMember: () => () => false
}))

vi.mock(
  '@/app/(dashboard)/guild-management/members/components/hooks/useMemberData',
  () => ({
    useMemberData: () => ({
      tokenData: {},
      tokenDataError: null,
      refetchTokenData: vi.fn(),
      bossPerformanceData: {},
      availableBosses: []
    })
  })
)

import { DataTable } from '@tacticus/ui-kit'
import GuildWarBattlefields from '@/app/(dashboard)/wars/maps/_components/GuildWarBattlefields'
import MemberManagement from '@/app/(dashboard)/guild-management/members/MemberManagement'
import type { ExtendedMember } from '@/app/(dashboard)/guild-management/members/components'
import OnboardingDashboardClient from '@/app/(public)/onboarding/dashboard/OnboardingDashboardClient'
import { ProfileTab } from '@/app/components/playerstats/ProfileTab'
import type { PlayerStats as PlayerStatsData } from '@/app/components/playerstats/types'
import type {
  OnboardingJob,
  OnboardingProgress
} from '@tacticus/app-core/onboarding.types'
import type { PlayerMapping } from '@tacticus/app-core/types'

describe('Hydration determinism across locales and clocks', () => {
  let container: HTMLDivElement
  let root: Root | undefined

  beforeEach(() => {
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('{}', { status: 200 }))
    )
    container = document.createElement('div')
    document.body.appendChild(container)
  })

  afterEach(() => {
    act(() => root?.unmount())
    root = undefined
    container.remove()
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })

  it('hydrates GuildWarBattlefields zone scores without a mismatch when client default locale differs', async () => {
    const originalToLocaleString = Number.prototype.toLocaleString
    vi.spyOn(Number.prototype, 'toLocaleString').mockImplementation(function (
      this: number,
      locales,
      options
    ) {
      return originalToLocaleString.call(this, locales ?? 'en-US', options)
    })

    const element = <GuildWarBattlefields />
    container.innerHTML = renderToString(element)
    expect(container.textContent).toContain('40,000 pts')

    // Simulate a browser whose default locale uses dot thousands separators.
    vi.spyOn(Number.prototype, 'toLocaleString').mockImplementation(function (
      this: number,
      locales,
      options
    ) {
      return originalToLocaleString.call(this, locales ?? 'de-DE', options)
    })

    const onRecoverableError = vi.fn()
    await act(async () => {
      root = hydrateRoot(container, element, { onRecoverableError })
    })

    expect(onRecoverableError).not.toHaveBeenCalled()
    expect(container.textContent).toContain('40,000 pts')
  })

  it('hydrates OnboardingDashboardClient without a mismatch when the clock advances before hydration', async () => {
    const baseTime = Date.parse('2026-06-01T12:00:00.000Z')
    const nowSpy = vi.spyOn(Date, 'now').mockReturnValue(baseTime + 5_000)

    const initialProgress: OnboardingProgress = {
      user_id: 'user-synthetic-1',
      guild_mode: 'new_guild',
      role_intent: 'leader',
      guild_code: 'SYNTH',
      guild_name: 'Synthetic Guild',
      guild_status: 'complete',
      guild_error_message: null,
      guild_can_retry: false,
      guild_attempt_generation: 1,
      guild_lock_expires_at: null,
      sync_status: 'complete',
      sync_progress: 100,
      sync_records_synced: 42,
      sync_error_message: null,
      sync_can_retry: false,
      profile_status: 'not_started',
      player_id: null,
      player_name: null,
      profile_error_message: null,
      profile_can_retry: true,
      created_at: '2026-06-01T11:59:00.000Z',
      updated_at: '2026-06-01T12:00:00.000Z'
    }
    const initialJob: OnboardingJob = {
      id: 'job-synthetic-1',
      user_id: 'user-synthetic-1',
      guild_code: 'SYNTH',
      cluster_code: null,
      job_type: 'guild_initial_sync',
      status: 'completed',
      attempts: 1,
      max_attempts: 3,
      payload: null,
      result: null,
      error_message: null,
      last_error_at: null,
      created_at: '2026-06-01T11:59:55.000Z',
      started_at: '2026-06-01T11:59:56.000Z',
      completed_at: '2026-06-01T12:00:00.000Z',
      updated_at: '2026-06-01T12:00:00.000Z'
    }

    const element = (
      <OnboardingDashboardClient
        user={{
          id: 'user-synthetic-1',
          email: 'pilot@example.test',
          displayName: 'Synthetic Pilot'
        }}
        initialProgress={initialProgress}
        initialSyncStatus={{
          guild_code: 'SYNTH',
          status: 'healthy',
          queue_status: 'idle',
          records_synced: 42,
          last_sync: '2026-06-01T12:00:00.000Z',
          full_sync_success: true,
          updated_at: '2026-06-01T12:00:00.000Z'
        }}
        initialJob={initialJob}
        initialCluster={null}
        initialClusterGuilds={[]}
      />
    )

    container.innerHTML = renderToString(element)
    expect(container.textContent).toContain('Last sync: —')
    expect(container.textContent).not.toContain('5 seconds ago')

    // Advance the client clock by 5 seconds before hydrating.
    nowSpy.mockReturnValue(baseTime + 10_000)

    const onRecoverableError = vi.fn()
    await act(async () => {
      root = hydrateRoot(container, element, { onRecoverableError })
    })

    expect(onRecoverableError).not.toHaveBeenCalled()
    expect(container.textContent).toContain('Updated 10 seconds ago')
    expect(container.textContent).toContain('Last sync: 10 seconds ago')
  })

  it('hydrates DataTable string sorting without a mismatch when client default collation differs', async () => {
    const originalLocaleCompare = String.prototype.localeCompare
    vi.spyOn(String.prototype, 'localeCompare').mockImplementation(function (
      this: string,
      compareString,
      locales,
      options
    ) {
      return originalLocaleCompare.call(
        this,
        compareString,
        locales ?? 'en-US',
        options
      )
    })

    const rows = [
      { id: 'r1', name: 'Zara' },
      { id: 'r2', name: 'Åke' }
    ]
    const element = (
      <DataTable
        rows={rows}
        rowKey={(row) => row.id}
        defaultSort={{ key: 'name', direction: 'asc' }}
        columns={[
          {
            key: 'name',
            header: 'Name',
            sortable: true,
            sortValue: (row) => row.name,
            render: (row) => row.name
          }
        ]}
      />
    )

    container.innerHTML = renderToString(element)

    // In Swedish collation, Å sorts after Z; en-US sorts Å before Z.
    vi.spyOn(String.prototype, 'localeCompare').mockImplementation(function (
      this: string,
      compareString,
      locales,
      options
    ) {
      return originalLocaleCompare.call(
        this,
        compareString,
        locales ?? 'sv-SE',
        options
      )
    })

    const onRecoverableError = vi.fn()
    await act(async () => {
      root = hydrateRoot(container, element, { onRecoverableError })
    })

    expect(onRecoverableError).not.toHaveBeenCalled()
    const cells = Array.from(container.querySelectorAll('tbody td')).map(
      (cell) => cell.textContent
    )
    expect(cells).toEqual(['Åke', 'Zara'])
  })

  it('hydrates MemberManagement without a mismatch when client default collation differs', async () => {
    const originalLocaleCompare = String.prototype.localeCompare
    vi.spyOn(String.prototype, 'localeCompare').mockImplementation(function (
      this: string,
      compareString,
      locales,
      options
    ) {
      return originalLocaleCompare.call(
        this,
        compareString,
        locales ?? 'en-US',
        options
      )
    })

    const makeMember = (id: number, name: string): ExtendedMember => ({
      api_key_added_at: null,
      api_key_is_valid: null,
      api_key_last_verified: null,
      assigned_at: null,
      assigned_by: null,
      assignment_notes: null,
      auto_generated: null,
      avatar_unit_id: null,
      avatar_url: null,
      boss_preferences: null,
      cluster_code: null,
      cluster_id: null,
      consecutive_api_key_failures: 0,
      created_at: null,
      discord_user_id: null,
      discord_username: null,
      display_name: name,
      guild_code: 'SYNTH',
      hasApiKey: false,
      has_duplicate_name: null,
      id,
      is_active: true,
      is_app_admin: false,
      is_current: true,
      last_active_at: null,
      last_api_key_failure_at: null,
      last_battle_time: null,
      last_sync_at: null,
      last_sync_bombs: null,
      last_sync_tokens: null,
      next_bomb_seconds: null,
      next_token_seconds: null,
      notify_boss_kills: null,
      notify_prime_kills: null,
      notify_when_capped: null,
      officer_notes: null,
      original_display_name: null,
      ownership_attestation_id: null,
      patreon_user_id: null,
      player_id: `p-${id}`,
      player_level: null,
      player_notes: null,
      player_power: null,
      preferences_updated_at: null,
      primary_boss: null,
      primary_team: null,
      protected: null,
      role: 'member',
      secondary_boss: null,
      secondary_team: null,
      tacticus_api_key_encrypted: null,
      tacticus_share_url: null,
      tertiary_team: null,
      theme_preference: null,
      timezone: null,
      updated_at: null,
      user_id: null,
      username: null
    })

    const element = (
      <MemberManagement
        initialMembers={[makeMember(1, 'Zara'), makeMember(2, 'Åke')]}
        userRole="officer"
        userGuildCode="SYNTH"
        claimedProfiles={0}
      />
    )

    container.innerHTML = renderToString(element)

    vi.spyOn(String.prototype, 'localeCompare').mockImplementation(function (
      this: string,
      compareString,
      locales,
      options
    ) {
      return originalLocaleCompare.call(
        this,
        compareString,
        locales ?? 'sv-SE',
        options
      )
    })

    const onRecoverableError = vi.fn()
    await act(async () => {
      root = hydrateRoot(container, element, { onRecoverableError })
    })

    expect(onRecoverableError).not.toHaveBeenCalled()
    // Fixed en-US collation: the accented name sorts with its base letter
    // ("Åke" before "Zara") even though the client default locale (sv-SE)
    // would place Å after Z.
    const text = container.textContent ?? ''
    expect(text.indexOf('Åke')).toBeGreaterThanOrEqual(0)
    expect(text.indexOf('Åke')).toBeLessThan(text.indexOf('Zara'))
  })

  it('hydrates ProfileTab date fields without a mismatch when client default locale differs', async () => {
    const originalToLocaleDateString = Date.prototype.toLocaleDateString
    vi.spyOn(Date.prototype, 'toLocaleDateString').mockImplementation(function (
      this: Date,
      locales,
      options
    ) {
      return originalToLocaleDateString.call(this, locales ?? 'en-US', options)
    })

    const mapping: PlayerMapping = {
      api_key_added_at: null,
      api_key_is_valid: null,
      api_key_last_verified: null,
      assigned_at: null,
      assigned_by: null,
      assignment_notes: null,
      auto_generated: null,
      avatar_unit_id: null,
      avatar_url: null,
      boss_preferences: null,
      cluster_code: null,
      cluster_id: null,
      consecutive_api_key_failures: 0,
      created_at: '2026-03-15T12:00:00.000Z',
      discord_user_id: null,
      discord_username: null,
      display_name: 'Synthetic Commander',
      guild_code: 'SYNTH',
      has_duplicate_name: null,
      id: 1,
      is_active: true,
      is_app_admin: false,
      is_current: true,
      last_active_at: null,
      last_api_key_failure_at: null,
      last_battle_time: null,
      last_sync_at: null,
      last_sync_bombs: null,
      last_sync_tokens: null,
      next_bomb_seconds: null,
      next_token_seconds: null,
      notify_boss_kills: null,
      notify_prime_kills: null,
      notify_when_capped: null,
      officer_notes: null,
      original_display_name: null,
      ownership_attestation_id: null,
      patreon_user_id: null,
      player_id: 'p-1',
      player_level: null,
      player_notes: null,
      player_power: null,
      preferences_updated_at: null,
      primary_boss: null,
      primary_team: null,
      protected: null,
      role: 'member',
      secondary_boss: null,
      secondary_team: null,
      tacticus_api_key_encrypted: null,
      tacticus_share_url: null,
      tertiary_team: null,
      theme_preference: null,
      timezone: null,
      updated_at: '2026-06-01T12:00:00.000Z',
      user_id: 'user-synthetic-1',
      username: null
    }

    const emptyStats = {} as PlayerStatsData
    const element = (
      <ProfileTab
        playerMapping={mapping}
        assignments={null}
        tokenAvailability={null}
        playerStats={emptyStats}
        resolvedGuildCode="SYNTH"
        resolvedGuildName="Synthetic Guild"
        userRole="member"
        hasValidCluster={false}
      />
    )

    container.innerHTML = renderToString(element)
    expect(container.textContent).not.toContain('6/1/2026')
    expect(container.textContent).not.toContain('3/15/2026')

    // Client locale formats dates differently (dd.mm.yyyy vs m/d/yyyy).
    vi.spyOn(Date.prototype, 'toLocaleDateString').mockImplementation(function (
      this: Date,
      locales,
      options
    ) {
      return originalToLocaleDateString.call(this, locales ?? 'de-DE', options)
    })

    const onRecoverableError = vi.fn()
    await act(async () => {
      root = hydrateRoot(container, element, { onRecoverableError })
    })

    expect(onRecoverableError).not.toHaveBeenCalled()
    expect(container.textContent).toContain('1.6.2026')
    expect(container.textContent).toContain('15.3.2026')
  })
})

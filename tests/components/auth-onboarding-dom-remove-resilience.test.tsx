import React from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import ClaimPage from '@/app/(public)/onboarding/claim/ClientPage'
import { SyncStatusCard } from '@/app/(public)/onboarding/dashboard/OnboardingStatusCards'
import OnboardingDashboardClient from '@/app/(public)/onboarding/dashboard/OnboardingDashboardClient'
import { LinkifiedText } from '@/app/components/ui/LinkifiedText'
import OAuthAccountLink from '@/app/components/auth/OAuthAccountLink'
import type {
  OnboardingJob,
  OnboardingProgress
} from '@tacticus/app-core/onboarding.types'

const searchParams = vi.hoisted(() => ({ current: new URLSearchParams() }))
const mockGetUser = vi.hoisted(() => vi.fn())
const mockRpc = vi.hoisted(() => vi.fn())
const mockUnlinkIdentity = vi.hoisted(() => vi.fn())

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
  useSearchParams: () => searchParams.current,
  usePathname: () => '/onboarding/claim'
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

vi.mock('@/app/lib/db/client', () => ({
  dbClient: () => ({
    auth: {
      getUser: mockGetUser,
      unlinkIdentity: mockUnlinkIdentity,
      linkIdentity: vi.fn(),
      updateUser: vi.fn()
    },
    rpc: mockRpc
  })
}))

vi.mock('@/app/lib/logging/client', () => ({
  createComponentLogger: () => ({
    debug: vi.fn(),
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn()
  })
}))

/**
 * Mirrors browser page-translation DOM mutations (wrapping non-empty text
 * nodes inside nested <font> elements, detaching them from their React parent).
 */
function simulateBrowserTranslation(root: Element): number {
  const textNodes: Text[] = []
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
  let current = walker.nextNode()
  while (current) {
    const textNode = current as Text
    const parent = textNode.parentElement
    if (
      textNode.nodeValue &&
      textNode.nodeValue.trim().length > 0 &&
      parent &&
      parent.tagName.toLowerCase() !== 'font'
    ) {
      textNodes.push(textNode)
    }
    current = walker.nextNode()
  }

  for (const textNode of textNodes) {
    const parent = textNode.parentNode
    if (!parent) continue
    const outerFont = document.createElement('font')
    const innerFont = document.createElement('font')
    parent.replaceChild(outerFont, textNode)
    outerFont.appendChild(innerFont)
    innerFont.appendChild(textNode)
  }

  return textNodes.length
}

function makeProgress(
  overrides: Partial<OnboardingProgress> = {}
): OnboardingProgress {
  return {
    user_id: 'user-1',
    guild_mode: 'new_guild',
    role_intent: 'member',
    guild_code: 'SYNTH',
    guild_name: 'Synthetic Guild',
    guild_status: 'complete',
    guild_error_message: null,
    guild_can_retry: true,
    guild_attempt_generation: 0,
    guild_lock_expires_at: null,
    sync_status: 'pending',
    sync_error_message: null,
    sync_can_retry: true,
    sync_records_synced: 0,
    sync_progress: 0,
    profile_status: 'not_started',
    player_id: null,
    player_name: null,
    profile_error_message: null,
    profile_can_retry: true,
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-01T00:00:00Z',
    ...overrides
  }
}

describe('DOM translation removeChild resilience for auth and onboarding views', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    searchParams.current = new URLSearchParams()
    mockGetUser.mockResolvedValue({
      data: { user: { id: 'user-1', email: 'player@example.test' } }
    })
    mockRpc.mockResolvedValue({
      data: {
        valid: true,
        player_id: 'player-1',
        display_name: 'Synthetic Commander',
        guild_code: 'SYNTH',
        guild_name: 'Synthetic Guild'
      },
      error: null
    })
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('transitions ClaimPage corridor copy and step 1/2 badges cleanly under translated DOM', async () => {
    let resolveProgress!: (value: Response) => void
    const progressPromise = new Promise<Response>((resolve) => {
      resolveProgress = resolve
    })

    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input)
        if (url.includes('/api/onboarding/progress')) {
          return progressPromise
        }
        if (url.includes('/api/onboarding/validate-player-key')) {
          return {
            ok: true,
            status: 200,
            json: async () => ({
              success: true,
              playerName: 'Synthetic Commander'
            })
          } as Response
        }
        return {
          ok: true,
          status: 200,
          json: async () => ({})
        } as Response
      })
    )

    const { container } = render(<ClaimPage />)

    await screen.findByRole('link', { name: /Open the onboarding dashboard/i })
    expect(simulateBrowserTranslation(container)).toBeGreaterThan(0)

    await act(async () => {
      resolveProgress({
        ok: true,
        status: 200,
        json: async () => ({ canSelfClaimSeat: false })
      } as Response)
    })

    await screen.findByText(/Register New Guild/i)
    expect(simulateBrowserTranslation(container)).toBeGreaterThan(0)

    fireEvent.change(screen.getByLabelText(/Invite code/i), {
      target: { value: 'SYNTH123456' }
    })
    fireEvent.click(screen.getByRole('button', { name: /Verify/i }))

    await screen.findByText(/Code Verified/i)
    expect(simulateBrowserTranslation(container)).toBeGreaterThan(0)

    fireEvent.change(screen.getByLabelText(/Player API key/i), {
      target: { value: 'synthetic-api-key-value' }
    })
    fireEvent.click(screen.getByRole('button', { name: /Validate/i }))

    await screen.findByText(/API Key Validated/i)
    expect(simulateBrowserTranslation(container)).toBeGreaterThan(0)

    fireEvent.click(
      screen.getByRole('button', { name: /Use a different key/i })
    )
    await screen.findByLabelText(/Player API key/i)
  })

  it('transitions SyncStatusCard job error message to processing copy under translated DOM', () => {
    const failedJob: OnboardingJob = {
      id: 'job-1',
      user_id: 'user-1',
      guild_code: 'SYNTH',
      cluster_code: null,
      job_type: 'guild_initial_sync',
      status: 'failed',
      attempts: 1,
      max_attempts: 3,
      payload: null,
      result: null,
      error_message: 'Synthetic upstream timeout',
      last_error_at: '2026-01-01T00:00:02Z',
      created_at: '2026-01-01T00:00:00Z',
      started_at: '2026-01-01T00:00:01Z',
      completed_at: null,
      updated_at: '2026-01-01T00:00:02Z'
    }
    const baseProps = {
      progress: makeProgress({ sync_status: 'failed' }),
      status: { label: 'Sync failed', type: 'error' as const },
      latestJobStatus: 'Failed',
      jobRelative: '1m ago',
      lastSyncRelative: null,
      syncMetaStatus: null,
      guildComplete: true,
      syncComplete: false,
      mode: 'new_guild' as const,
      pendingSync: false,
      onStartSync: vi.fn()
    }

    const { container, rerender } = render(
      <SyncStatusCard {...baseProps} job={failedJob} />
    )
    expect(container).toHaveTextContent(
      'Last error: Synthetic upstream timeout'
    )
    expect(simulateBrowserTranslation(container)).toBeGreaterThan(0)

    rerender(
      <SyncStatusCard
        {...baseProps}
        progress={makeProgress({ sync_status: 'syncing' })}
        status={{ label: 'Syncing...', type: 'pending' }}
        latestJobStatus="Processing"
        job={{ ...failedJob, status: 'processing', error_message: null }}
      />
    )
    expect(container).toHaveTextContent(/importing data in the background/i)
  })

  it('transitions OnboardingDashboardClient header StatusLabel cleanly under translated DOM', async () => {
    const completedProgress = makeProgress({
      sync_status: 'complete',
      profile_status: 'complete',
      player_name: 'Synthetic Commander'
    })
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({
        ok: true,
        status: 200,
        json: async () => ({
          progress: completedProgress,
          syncStatus: null,
          latestJob: null,
          cluster: null,
          clusterGuilds: [],
          guildAwaitingFirstClaim: false,
          canSelfClaimSeat: false
        })
      }))
    )

    const { container } = render(
      <OnboardingDashboardClient
        user={{
          id: 'user-1',
          email: 'player@example.test',
          displayName: 'Synthetic Commander'
        }}
        initialProgress={makeProgress({
          sync_status: 'complete',
          profile_status: 'not_started'
        })}
        initialSyncStatus={null}
        initialJob={null}
        initialCluster={null}
        initialClusterGuilds={[]}
      />
    )

    expect(container).toHaveTextContent('In progress')
    expect(simulateBrowserTranslation(container)).toBeGreaterThan(0)

    fireEvent.click(screen.getByRole('button', { name: /Refresh/i }))

    await waitFor(() => {
      expect(container).toHaveTextContent('Onboarding complete')
    })
  })

  it('transitions LinkifiedText between linked and plain messages cleanly under translated DOM', () => {
    const { container, rerender } = render(
      <LinkifiedText text="Visit [Docs](https://example.com) for help." />
    )
    expect(screen.getByRole('link', { name: 'Docs' })).toBeInTheDocument()
    expect(simulateBrowserTranslation(container)).toBeGreaterThan(0)

    rerender(<LinkifiedText text="Plain error message without links." />)
    expect(container).toHaveTextContent('Plain error message without links.')
    expect(screen.queryByRole('link')).toBeNull()
  })

  it('transitions OAuthAccountLink status copy cleanly under translated DOM', async () => {
    mockGetUser.mockResolvedValue({
      data: {
        user: {
          id: 'user-1',
          identities: [
            {
              id: 'id-1',
              provider: 'discord',
              identity_data: { global_name: 'SyntheticPilot' }
            }
          ]
        }
      }
    })

    const { container, rerender } = render(
      <OAuthAccountLink
        provider="discord"
        isLinked={true}
        displayName="SyntheticPilot"
      />
    )
    await screen.findByText('SyntheticPilot')
    const statusRegion = screen.getByRole('status')
    expect(simulateBrowserTranslation(container)).toBeGreaterThan(0)

    rerender(
      <OAuthAccountLink
        provider="discord"
        isLinked={false}
        displayName={null}
      />
    )
    expect(container).toHaveTextContent('Not linked')
    // The live region must stay mounted across link changes so assistive
    // technology announces the new state.
    expect(screen.getByRole('status')).toBe(statusRegion)
    expect(simulateBrowserTranslation(container)).toBeGreaterThan(0)

    rerender(
      <OAuthAccountLink
        provider="discord"
        isLinked={true}
        displayName="SyntheticPilot"
      />
    )
    expect(container).toHaveTextContent('SyntheticPilot')
  })
})

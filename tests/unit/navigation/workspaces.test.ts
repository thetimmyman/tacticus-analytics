import { describe, expect, it, vi } from 'vitest'
import {
  getVisibleWorkspaceSections,
  resolveActiveWorkspace,
  workspaces
} from '@/app/components/navigation/workspaces'

describe('workspace visibility', () => {
  const raid = workspaces.find((workspace) => workspace.id === 'raid')
  const guildOps = workspaces.find((workspace) => workspace.id === 'guild-ops')
  const tools = workspaces.find((workspace) => workspace.id === 'tools')

  it('keeps Webhook health in hosted leader Settings', () => {
    const href = '/error-monitoring'
    const workspace = resolveActiveWorkspace(href)
    expect(workspace.id).toBe('settings')
    for (const effectiveRole of [
      'leader',
      'officer',
      'member',
      'onboarding'
    ] as const) {
      const entry = (inactive = false) =>
        getVisibleWorkspaceSections(workspace, {
          effectiveRole,
          hasProfile: !inactive,
          hideAnalytics: inactive
        }).find((s) => s.href === href)
      if (effectiveRole === 'leader')
        expect(entry()?.label).toBe('Webhook health')
      else expect(entry()).toBeUndefined()
      expect(entry(true)).toBeUndefined()
    }
    vi.stubEnv('NEXT_PUBLIC_RUNTIME_PROFILE', 'desktop')
    try {
      expect(
        getVisibleWorkspaceSections(workspace, {
          effectiveRole: 'leader'
        }).some((s) => s.href === href)
      ).toBe(false)
    } finally {
      vi.unstubAllEnvs()
    }
  })
  it('lists the error code reference in Settings for active guild members', () => {
    const href = '/error-codes'
    const workspace = resolveActiveWorkspace(href)
    expect(workspace.id).toBe('settings')
    for (const effectiveRole of [
      'member',
      'officer',
      'leader',
      'onboarding'
    ] as const) {
      const entry = (inactive = false) =>
        getVisibleWorkspaceSections(workspace, {
          effectiveRole,
          hideAnalytics: inactive,
          hasProfile: !inactive
        }).find((s) => s.href === href)
      if (effectiveRole === 'onboarding') expect(entry()).toBeUndefined()
      else expect(entry()?.label).toBe('Error codes')
      expect(entry(true)).toBeUndefined()
    }
  })

  it('opens the roadmap within Community from signed-in navigation', () => {
    const workspace = resolveActiveWorkspace('/community/roadmap')
    expect(workspace.id).toBe('community')
    expect(
      getVisibleWorkspaceSections(workspace, { effectiveRole: 'member' }).find(
        (s) => s.href === '/community/roadmap'
      )?.label
    ).toBe('Roadmap')
  })

  it('links War Explorer from active member navigation', () => {
    const war = resolveActiveWorkspace('/war-explorer')
    expect(war.id).toBe('war')
    for (const effectiveRole of [
      'member',
      'officer',
      'leader',
      'onboarding'
    ] as const) {
      const sections = (hasProfile: boolean, hideAnalytics = false) =>
        getVisibleWorkspaceSections(war, {
          effectiveRole,
          hasProfile,
          hideAnalytics,
          isAlphaDeployment: false
        }).find((section) => section.href === '/war-explorer')
      if (effectiveRole === 'onboarding') expect(sections(true)).toBeUndefined()
      else
        expect(sections(true)).toMatchObject({
          label: 'War Explorer',
          releaseStage: 'public'
        })
      expect(sections(false)).toBeUndefined()
      expect(sections(true, true)).toBeUndefined()
    }
  })
  it('places Roster Development in Guild Ops only for active officer and leader navigation', () => {
    const href = '/roster-development'
    expect(resolveActiveWorkspace(href).id).toBe('guild-ops')
    for (const effectiveRole of [
      'onboarding',
      'member',
      'officer',
      'leader'
    ] as const) {
      const sections = getVisibleWorkspaceSections(guildOps!, {
        effectiveRole,
        isAlphaDeployment: false
      })
      const entry = sections.find((s) => s.href === href)
      if (effectiveRole === 'officer' || effectiveRole === 'leader') {
        expect(entry).toMatchObject({
          label: 'Roster Development',
          releaseStage: 'public'
        })
      } else expect(entry).toBeUndefined()
      expect(
        getVisibleWorkspaceSections(guildOps!, {
          effectiveRole,
          hasProfile: false,
          hideAnalytics: true
        }).some((s) => s.href === href)
      ).toBe(false)
    }
  })
  it('surfaces Playbooks as the consolidated Herald entry point', () => {
    expect(raid).toBeDefined()
    expect(guildOps).toBeDefined()

    for (const effectiveRole of ['member', 'officer', 'leader'] as const) {
      for (const isAlphaDeployment of [false, true]) {
        const raidSections = getVisibleWorkspaceSections(raid!, {
          effectiveRole,
          isAlphaDeployment
        })
        const guildOpsSections = getVisibleWorkspaceSections(guildOps!, {
          effectiveRole,
          isAlphaDeployment
        })

        expect(raidSections.map((section) => section.href)).toContain(
          '/boss-playbooks'
        )
        expect(guildOpsSections.map((section) => section.href)).not.toContain(
          '/guild-ops/herald'
        )
      }
    }

    expect(
      raid?.sections.find((section) => section.href === '/boss-playbooks')
    ).toMatchObject({
      label: 'Playbooks',
      releaseStage: 'public'
    })
  })

  it('resolves /boss-assignments to the Guild Ops workspace (relocation)', () => {
    expect(resolveActiveWorkspace('/boss-assignments').id).toBe('guild-ops')
    expect(resolveActiveWorkspace('/boss-assignments/current').id).toBe(
      'guild-ops'
    )
    const guildOps = workspaces.find(
      (workspace) => workspace.id === 'guild-ops'
    )
    expect(
      guildOps?.sections.find((section) => section.href === '/boss-assignments')
    ).toMatchObject({
      label: 'Boss Assignments',
      roles: ['member', 'officer', 'leader']
    })
    const adminWs = workspaces.find((workspace) => workspace.id === 'admin')
    expect(adminWs?.match).not.toContain('/boss-assignments')
    expect(
      adminWs?.sections.find((section) => section.href === '/boss-assignments')
    ).toBeUndefined()
  })

  it('keeps Tools limited to external community resources', () => {
    expect(tools).toBeDefined()
    expect(tools?.match).toEqual([])
    expect(tools?.sections.length).toBeGreaterThan(0)
    expect(tools?.sections.every((section) => section.external)).toBe(true)
    expect(
      tools?.sections.some((section) => section.href.startsWith('/'))
    ).toBe(false)
  })

  it('hides the Admin workspace from non-admins', () => {
    const admin = workspaces.find((workspace) => workspace.id === 'admin')
    expect(admin).toBeDefined()
    const sectionsForOfficer = getVisibleWorkspaceSections(admin!, {
      effectiveRole: 'officer',
      isAppAdmin: false
    })
    expect(sectionsForOfficer).toHaveLength(0)
    const sectionsForAdmin = getVisibleWorkspaceSections(admin!, {
      effectiveRole: 'officer',
      isAppAdmin: true
    })
    expect(sectionsForAdmin.map((s) => s.href)).toEqual([
      '/admin/feature-releases',
      '/admin/raid-config'
    ])
    expect(sectionsForAdmin.map((s) => s.label)).toEqual([
      'Admin dashboard',
      'Raid overrides'
    ])
    expect(sectionsForAdmin.every((s) => s.appAdminOnly)).toBe(true)
    expect(
      sectionsForAdmin.find(
        (section) => section.href === '/guild-management/exports'
      )
    ).toBeUndefined()
  })

  // Inactive sessions get a recovery-safe allowlist, never generic member links.
  it('exposes only recovery-safe navigation for inactive sessions', () => {
    const visible = Object.fromEntries(
      workspaces.map((workspace) => [
        workspace.id,
        getVisibleWorkspaceSections(workspace, {
          effectiveRole: 'member',
          hasProfile: false,
          hideAnalytics: true,
          isAlphaDeployment: false
        }).map((section) => section.href)
      ])
    )

    expect(visible).toEqual({
      command: ['/home', '/explore'],
      raid: [],
      'guild-ops': [],
      war: [],
      tools: [],
      community: [
        '/creators',
        '/support-creator',
        '/acknowledgements',
        'https://discord.gg/vd9Htx6Xs4'
      ],
      settings: [],
      admin: []
    })
  })
})

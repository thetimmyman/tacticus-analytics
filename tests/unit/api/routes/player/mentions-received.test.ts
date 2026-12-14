import { beforeEach, describe, expect, it, vi } from 'vitest'
vi.mock('@/app/lib/player-mapping-relations', () => ({
  CURRENT_USER_PLAYER_MAPPING: 'player_mapping'
}))

const { dbMock, requireSessionUserMock } = vi.hoisted(() => ({
  dbMock: vi.fn(),
  requireSessionUserMock: vi.fn()
}))

vi.mock('@/app/lib/db', () => ({ db: dbMock }))
vi.mock('@/app/lib/api/session-user', () => ({
  requireSessionUser: requireSessionUserMock
}))
vi.mock('@/app/lib/middleware/errorHandler', () => ({
  withErrorHandler: <Handler>(handler: Handler): Handler => handler
}))

import { GET } from '@/app/api/player/mentions-received/route'

describe('GET /api/player/mentions-received', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    requireSessionUserMock.mockResolvedValue({ id: 'user-1' })
  })

  it('counts real delivered pings while excluding suppression and manual audits', async () => {
    const mappingSelect = vi.fn()
    const mappingEq = vi.fn()
    const mappingSingle = vi.fn().mockResolvedValue({
      data: {
        guild_code: 'EXAMPLE',
        primary_team: 'multi-hit',
        secondary_team: null,
        tertiary_team: null
      }
    })
    const mappingQuery = {
      select: mappingSelect,
      eq: mappingEq,
      maybeSingle: mappingSingle
    }
    mappingSelect.mockReturnValue(mappingQuery)
    mappingEq.mockReturnValue(mappingQuery)

    const roleSelect = vi.fn()
    const roleEq = vi.fn()
    const roleIn = vi.fn().mockResolvedValue({
      data: [
        {
          discord_role_id: 'role-1',
          display_label: 'Multi-Hit',
          meta_team_slug: 'multi-hit'
        }
      ]
    })
    const roleQuery = { select: roleSelect, eq: roleEq, in: roleIn }
    roleSelect.mockReturnValue(roleQuery)
    roleEq.mockReturnValue(roleQuery)

    const logSelect = vi.fn()
    const logEq = vi.fn()
    const logGte = vi.fn()
    const logNot = vi.fn().mockImplementation(() => {
      const deliveredPing = { id: 'log-a', mentioned_roles: ['role-1'] }
      const suppressedAudit = { mentioned_roles: ['role-1'] }
      const manualAudit = { mentioned_roles: ['role-1'] }
      const excludesSuppressed = logEq.mock.calls.some(
        ([column, value]) =>
          column === 'suppressed_by_master_toggle' && value === false
      )
      const excludesManualOverrides = logEq.mock.calls.some(
        ([column, value]) => column === 'manual_override' && value === false
      )
      return Promise.resolve({
        count: excludesSuppressed && excludesManualOverrides ? 1 : 3,
        data:
          excludesSuppressed && excludesManualOverrides
            ? [deliveredPing]
            : [deliveredPing, suppressedAudit, manualAudit]
      })
    })
    const logQuery = {
      select: logSelect,
      eq: logEq,
      gte: logGte,
      not: vi.fn(() => logQuery),
      order: vi.fn(() => logQuery),
      range: logNot
    }
    logSelect.mockReturnValue(logQuery)
    logEq.mockReturnValue(logQuery)
    logGte.mockReturnValue(logQuery)

    const from = vi.fn((table: string) => {
      if (table === 'player_mapping') return mappingQuery
      if (table === 'herald_meta_role_mapping') return roleQuery
      if (table === 'discord_webhook_logs') return logQuery
      throw new Error(`Unexpected table: ${table}`)
    })
    dbMock.mockResolvedValue({ from })

    const response = await GET()
    const body = await response.json()

    expect(response.status).toBe(200)
    expect(body).toEqual({
      mentions: [{ role: 'Multi-Hit', count: 1 }]
    })
    expect(logEq).toHaveBeenCalledWith('suppressed_by_master_toggle', false)
    expect(logEq).toHaveBeenCalledWith('manual_override', false)
    expect(logEq).toHaveBeenCalledWith('status', 'delivered')
  })

  function setup(
    teams: string[] = [],
    failed = '',
    history: unknown[] = [
      { id: 'event-a', mentioned_roles: ['role-a', 'role-a', 'role-b'] },
      { id: 'event-b', mentioned_roles: ['role-b'] },
      { id: 'event-c', mentioned_roles: ['other'] }
    ]
  ) {
    const tables: Record<string, unknown> = {
      player_mapping: {
        guild_code: 'EXAMPLE',
        primary_team: teams[0],
        secondary_team: teams[1]
      },
      player_meta_roles: [
        { meta_team_id: 'team-a' },
        { meta_team_id: 'team-b' }
      ],
      meta_teams: [{ team_name: 'Multi-hit' }, { team_name: 'Mechanical' }],
      herald_meta_role_mapping: [
        {
          meta_team_slug: 'Multi-hit',
          discord_role_id: 'role-a',
          display_label: 'Example group'
        },
        {
          meta_team_slug: 'Mechanical',
          discord_role_id: 'role-b',
          display_label: 'Example group'
        }
      ],
      discord_webhook_logs: history
    }
    const filters = vi.fn()
    dbMock.mockResolvedValue({
      from: (table: string) => {
        const result = () => ({
          data: tables[table],
          count: Array.isArray(tables[table]) ? tables[table].length : null,
          error: failed === table ? { message: 'Example failure' } : null
        })
        const chain = {
          select: () => chain,
          eq: () => chain,
          in: (column: string, values: string[]) => {
            filters(table, column, values)
            return chain
          },
          maybeSingle: result,
          gte: () => chain,
          not: () => chain,
          order: () => chain,
          range: result,
          then: (resolve: (value: unknown) => void) => resolve(result())
        }
        return chain
      }
    })
    return filters
  }

  it('maps memberships to names before matching alerts, then counts each event once per label', async () => {
    const filters = setup()
    expect(await (await GET()).json()).toEqual({
      mentions: [{ role: 'Example group', count: 2 }]
    })
    expect(filters).toHaveBeenCalledWith('meta_teams', 'id', [
      'team-a',
      'team-b'
    ])
    expect(filters).toHaveBeenCalledWith(
      'herald_meta_role_mapping',
      'meta_team_slug',
      ['Multi-hit', 'Mechanical']
    )
  })
  it('keeps preferred teams first and treats a missing history separately', async () => {
    const filters = setup(['Multi-hit'], '', [])
    expect(await (await GET()).json()).toEqual({
      mentions: [],
      reason: 'no-history'
    })
    expect(filters).not.toHaveBeenCalledWith(
      'meta_teams',
      'id',
      expect.anything()
    )
  })

  it.each([
    'player_mapping',
    'player_meta_roles',
    'meta_teams',
    'herald_meta_role_mapping',
    'discord_webhook_logs'
  ])('does not report a zero when %s failed', async (table) => {
    setup([], table)
    await expect(GET()).rejects.toThrow(/unavailable/i)
  })
})

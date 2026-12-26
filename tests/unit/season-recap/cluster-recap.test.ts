import { beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({ raid: vi.fn() }))
vi.mock('server-only', () => ({}))
vi.mock('@/app/components/votlw/load-awards', () => ({
  loadVOTLWData: async () => ({ playerPoints: [], missingUsage: false })
}))
vi.mock('@/app/components/season-recap/load-raid', () => ({
  fetchRaid: mocks.raid
}))
vi.mock('@/app/components/season-recap/load-style', () => ({
  loadStyle: async () => ({})
}))
vi.mock('@/app/components/season-recap/identity', async (original) => ({
  ...(await original<object>()),
  palette: () => ({ light: '#ffffff' })
}))
vi.mock('@/app/lib/member-labels-server', () => ({
  getMemberLabelMap: async () => new Map()
}))

import { clusterRecap } from '@/app/lib/season-recap/recap'

const ENDS = '2030-01-15T10:00:00+00:00'
const synced = (name: string, last_successful_sync: string | null) => ({
  guild_code: name.toLowerCase(),
  display_name: name,
  last_successful_sync
})

function database(guilds: ReturnType<typeof synced>[]) {
  const rows: Record<string, unknown> = {
    clusters: { cluster_code: 'iron', display_name: 'Iron Concord' },
    season_calendar: { ends_at: ENDS },
    guild_config: guilds
  }
  const from = (table: string) => {
    const answer = { data: rows[table], error: null }
    const query = {
      select: () => query,
      eq: () => query,
      single: async () => answer,
      order: async () => answer
    }
    return query
  }
  return { from } as unknown as Parameters<typeof clusterRecap>[0]
}

describe('clusterRecap', () => {
  beforeEach(() => {
    mocks.raid.mockImplementation(async (_db, code: string) => ({
      tokens: code === 'silent' ? 0 : 10,
      damage: 1e6,
      players: [{ name: 'Ace', damage: 1e6 }]
    }))
  })

  it('names every guild that has not synced since the season ended', async () => {
    const recap = await clusterRecap(
      database([
        synced('Ready', '2030-01-15T10:10:00+00:00'),
        synced('Early', '2030-01-15T10:09:59+00:00'),
        synced('Silent', null)
      ]),
      'cluster',
      42,
      false
    )
    expect(recap?.payload.content).toMatch(
      /Incomplete: we don’t have final results from \*\*Early.*\*\* and \*\*Silent.*\*\*, so some of their damage may be missing\.$/
    )
    expect(recap?.payload.content).not.toContain('Ready')
  })

  it('says nothing when every guild has synced', async () => {
    const recap = await clusterRecap(
      database([synced('Ready', '2030-01-15T11:00:00+00:00')]),
      'cluster',
      42,
      false
    )
    expect(recap?.payload.content).toMatch(/used 10 tokens\.$/)
  })
})

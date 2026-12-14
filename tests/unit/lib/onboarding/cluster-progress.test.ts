import { describe, expect, it, vi } from 'vitest'
import { readSetupCluster } from '@/app/lib/onboarding/cluster-progress'
import { createChainedMock } from '@/tests/helpers/supabase-mock'
import type { TypedSupabaseClient } from '@tacticus/app-core/types'
vi.mock('@/app/lib/logging', () => ({
  createComponentLogger: () => ({ warn: vi.fn() })
}))
const group = {
  id: 'sample-id',
  cluster_code: 'SAMPLE',
  created_by: 'owner',
  display_name: 'Example Cluster',
  onboarding_completed: false,
  description: null
}
const guilds = ['NORTH', 'SOUTH', 'EAST'].map((guild_code) => ({
  guild_code,
  display_name: null,
  enabled: true,
  onboarding_completed: false
}))
const row = (guild_code: string, status: string) => ({
  guild_code,
  status,
  attempts: 1,
  max_attempts: 3,
  updated_at: '2026-04-07T12:00:00Z',
  payload: { extra: true },
  user_id: 'sample'
})
function mockData(
  pages: ReturnType<typeof createChainedMock>[],
  created = createChainedMock(group),
  members = createChainedMock(guilds)
) {
  const from = vi.fn((table: string) => {
    if (table === 'clusters') return created
    if (table === 'guild_config') return members
    if (table === 'onboarding_jobs' && pages.length) return pages.shift()
    throw new Error('Unexpected read')
  })
  return { client: { from } as unknown as TypedSupabaseClient, from }
}
describe('Cluster progress in setup', () => {
  it('reads only unresolved guilds after a page full of retries', async () => {
    const newest = createChainedMock([
      row('EAST', 'processing'),
      row('EAST', 'failed'),
      row('EAST', 'completed')
    ])
    const small = createChainedMock([row('SOUTH', 'queued')])
    const empty = createChainedMock([])
    const team = createChainedMock(guilds)
    const { client } = mockData(
      [newest, small, empty],
      createChainedMock(group),
      team
    )
    const data = await readSetupCluster(client, 'owner')
    expect(team.eq).toHaveBeenCalledWith('cluster_code', 'SAMPLE')
    expect(newest.in).toHaveBeenCalledWith('guild_code', [
      'NORTH',
      'SOUTH',
      'EAST'
    ])
    expect(small.in).toHaveBeenCalledWith('guild_code', ['NORTH', 'SOUTH'])
    expect(empty.in).toHaveBeenCalledWith('guild_code', ['NORTH'])
    expect(newest.limit).toHaveBeenCalledWith(3)
    expect(small.limit).toHaveBeenCalledWith(2)
    expect(newest.order).toHaveBeenNthCalledWith(1, 'created_at', {
      ascending: false
    })
    expect(newest.order).toHaveBeenNthCalledWith(2, 'id', { ascending: false })
    expect(data.clusterGuilds.map((g) => g.job?.status ?? null)).toEqual([
      null,
      'queued',
      'processing'
    ])
    expect(data.clusterIssue).toBeNull()
    expect(data.cluster?.can_requeue).toBe(true)
    expect(JSON.stringify(data)).not.toMatch(/payload|user_id|created_by/)
  })
  it('does not query an empty group or substitute a missing account', async () => {
    const { client, from } = mockData([], createChainedMock(null))
    expect(await readSetupCluster(client, 'member')).toEqual({
      cluster: null,
      clusterGuilds: [],
      clusterIssue: null
    })
    expect(from).toHaveBeenCalledTimes(1)
    const empty = mockData([], createChainedMock(group), createChainedMock([]))
    const info = await readSetupCluster(empty.client, 'owner')
    expect(info.clusterIssue).toBeNull()
    expect(info.clusterGuilds).toHaveLength(0)
    expect(empty.from).not.toHaveBeenCalledWith('onboarding_jobs')
  })
  it('keeps a read error distinct from no linked guilds', async () => {
    const { client, from } = mockData(
      [],
      createChainedMock(group),
      createChainedMock(null, { message: 'offline' })
    )
    const data = await readSetupCluster(client, 'owner')
    expect(data.clusterIssue).toBe('guilds')
    expect(data.cluster?.display_name).toBe('Example Cluster')
    expect(from).not.toHaveBeenCalledWith('onboarding_jobs')
  })
  it.each([
    createChainedMock(null, { message: 'offline' }),
    createChainedMock([row('OTHER', 'queued')]),
    createChainedMock([row('SOUTH', 'unrecognized')])
  ])(
    'keeps prior results and reports incomplete job state',
    async (unavailable) => {
      const { client, from } = mockData([
        createChainedMock([row('NORTH', 'completed')]),
        unavailable
      ])
      const data = await readSetupCluster(client, 'owner')
      expect(data.clusterIssue).toBe('imports')
      expect(data.clusterGuilds.map((g) => g.job?.status ?? null)).toEqual([
        'completed',
        null,
        null
      ])
      expect(from).toHaveBeenCalledTimes(4)
    }
  )
})

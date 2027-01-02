import { expect, it, vi } from 'vitest'
import { POST as batch } from '@/app/api/meta/boss-recommendations-batch/route'
import { POST as roi } from '@/app/api/meta/roster-roi/route'
import { atlasRow } from '@/tests/unit/meta/atlas-rows'
import { initNodeSolver } from '@/app/lib/boss-assignments/init-node-solver'
import { plannerBatch } from '@/packages/solver-core/src/wasmLoader'

vi.mock('@/app/lib/boss-assignments/init-node-solver', () => ({
  initNodeSolver: vi.fn(async () => true)
}))
vi.mock('@/packages/solver-core/src/wasmLoader', () => ({
  plannerBatch: vi.fn()
}))
vi.mock('@/app/lib/api/session-user', () => ({
  assertUnbannedAuthUser: vi.fn(),
  requireSessionUser: async () => ({ id: 'test' })
}))
vi.mock('@/app/lib/services/feature-access-gate', () => ({
  requireFeatureAccess: vi.fn()
}))
vi.mock('@/app/lib/services/feature-release-service', () => ({
  checkFeatureAccess: async () => ({ has_access: true })
}))
vi.mock('@/app/lib/meta/roster-strength', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/app/lib/meta/roster-strength')>()),
  fetchStrengthThresholds: async () => null
}))

const current = {
  boss_type: 'Test',
  season: 'S1',
  encounter_index: 1,
  rarity_set: 'L1',
  current_team_hash: 'low'
}
const rows = ['Alpha, Beta', 'Alpha, Gamma', 'Alpha, Beta', 'Alpha, Delta'].map(
  (team_composition, i) =>
    atlasRow({
      ...current,
      team_composition,
      team_hash: i === 0 ? 'low' : 'row' + i,
      typical_damage: 100 + i,
      meta_team: i < 2 ? null : '__custom__'
    })
)
function from(table: string) {
  const data = table === 'meta_atlas_data' ? rows : []
  const query = Object.assign(Promise.resolve({ data, error: null }), {
    select: vi.fn().mockReturnThis(),
    eq: vi.fn().mockReturnThis(),
    ilike: vi.fn().mockReturnThis(),
    gte: vi.fn().mockReturnThis(),
    in: vi.fn().mockReturnThis(),
    or: vi.fn().mockReturnThis(),
    not: vi.fn().mockReturnThis(),
    order: vi.fn().mockReturnThis(),
    limit: vi.fn().mockReturnThis(),
    range: vi.fn().mockReturnThis(),
    like: vi.fn().mockReturnThis(),
    maybeSingle: async () => ({ data: data[0] ?? null, error: null }),
    single: async () => ({
      data: { display_name: 'Example', guild_code: 'Test' }
    })
  })
  return query
}
vi.mock('@/app/lib/db', () => ({
  db: async () => ({
    from,
    auth: { getUser: async () => ({ data: { user: { id: 'test' } } }) }
  }),
  serviceDb: () => ({ from })
}))

it.each([
  ['batch', batch],
  ['roi', roi]
] as const)(
  'batches each group through the real %s resolver',
  async (name, post) => {
    const request = () =>
      new Request('http://localhost/api/meta/' + name, {
        method: 'POST',
        body: JSON.stringify({
          ...current,
          boss_types: ['Test'],
          current_teams: [current],
          roster: [
            { name: 'Alpha', rank: 12 },
            { name: 'Beta', rank: 12 }
          ]
        })
      })
    vi.mocked(plannerBatch).mockReturnValue(null)
    const fallback = await post(request())
    expect(fallback.status).toBe(200)
    const expected = await fallback.json()
    vi.clearAllMocks()
    const run = vi.fn(() => Uint32Array.of(0, 1))
    vi.mocked(plannerBatch).mockReturnValue(run)
    const response = await post(request())
    expect(response.status).toBe(200)
    const result = await response.json()
    expect(result).toEqual(expected)
    expect(initNodeSolver).toHaveBeenCalledTimes(1)
    expect(plannerBatch).toHaveBeenCalledWith('progression_edges')
    expect(run).toHaveBeenCalledTimes(2)
    expect(run).toHaveBeenCalledWith(
      Uint32Array.of(0, 2, 4),
      expect.any(Uint32Array),
      Float64Array.of(101, 100)
    )
    if (name !== 'roi') {
      const payload = result.results.Test
      expect(payload.meta_team_progressions).toMatchObject([
        { meta_team: '__custom__', upgrade_path: [{ swapped_in: 'Delta' }] },
        { meta_team: null, upgrade_path: [{ swapped_in: 'Gamma' }] }
      ])
    }
  }
)

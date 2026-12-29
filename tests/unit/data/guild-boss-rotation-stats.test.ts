import { expect, it, vi } from 'vitest'
import { getCurrentRotationBossStats } from '@/app/lib/data/guild-boss-rotation-stats'

const native = vi.hoisted(() => ({
  init: vi.fn(async () => true),
  probe: vi.fn()
}))
vi.mock('@/app/lib/boss-assignments/init-node-solver', () => ({
  initNodeSolver: native.init
}))
vi.mock('@tacticus/solver-core/wasmLoader', () => ({
  plannerBatch: native.probe
}))
vi.mock('@/app/lib/loki/season-configs', () => ({
  getSeasonConfigIdForOffset: () => ({ id: 'sample' }),
  getSeasonConfigById: () => ({
    bosses: [
      { boss_type: 'Alpha', rarity: 'Legendary', set: 0, encounter_id: 0 },
      { boss_type: 'Beta', rarity: 'Mythic', set: 1, encounter_id: 1 },
      { boss_type: 'Gamma', rarity: 'Mythic', set: 1, encounter_id: 2 },
      { boss_type: 'Delta', rarity: 'Rare', set: 1, encounter_id: 0 }
    ]
  })
}))
vi.mock('@/app/lib/data/boss-hp', () => ({
  getAllBossHp: async () => ({}),
  lookupBossHpByName: () => 100
}))
vi.mock('@/app/lib/data/prime-boss-hp', () => ({ lookupPrimeBossHp: () => 0 }))
const hit = {
  rarity: 'Legendary',
  set: 0,
  encounterId: 0,
  loopIndex: 0,
  damageDealt: 5,
  remainingHp: 0
}
function reader(...pages: ((typeof hit)[] | null)[]) {
  const query = {
    select: vi.fn().mockReturnThis(),
    eq: vi.fn().mockReturnThis(),
    or: vi.fn().mockReturnThis(),
    order: vi.fn().mockReturnThis(),
    range: vi.fn(async () => {
      const data = pages.shift()
      return { data, error: data === null ? { code: 'failed' } : null }
    })
  }
  const from = vi.fn(() => query)
  return {
    ...query,
    from,
    read: () => getCurrentRotationBossStats({ from } as never, 'sample', '42')
  }
}

it('reads only configured encounters together and preserves missing slots and real zeros', async () => {
  const db = reader([
    hit,
    { ...hit, loopIndex: 2, remainingHp: 1, damageDealt: 1 },
    { ...hit, rarity: 'Mythic', set: 1, encounterId: 1, damageDealt: 0 }
  ])
  const stats = await db.read()
  expect(db.from).toHaveBeenCalledTimes(1)
  expect(db.eq.mock.calls).toEqual([
    ['Guild', 'sample'],
    ['Season', '42'],
    ['damageType', 'Battle']
  ])
  expect(db.or).toHaveBeenCalledWith(
    'and(rarity.eq.Legendary,set.eq.0,encounterId.eq.0),and(rarity.eq.Mythic,set.eq.1,encounterId.eq.1),and(rarity.eq.Mythic,set.eq.1,encounterId.eq.2)'
  )
  expect(db.order.mock.calls.map(([field]) => field)).toEqual([
    'set',
    'loopIndex',
    'timestamp',
    'completedOn',
    'id'
  ])
  expect(stats).toEqual({
    Alpha__Legendary__1__0: {
      bossHp: 100,
      avgDamagePerHit: 3,
      avgTokensPerLoop: 1,
      tokensLastLoop: 1
    },
    Beta__Mythic__2__1: {
      bossHp: null,
      avgDamagePerHit: 0,
      avgTokensPerLoop: 1,
      tokensLastLoop: null
    },
    Gamma__Mythic__2__2: {
      bossHp: null,
      avgDamagePerHit: null,
      avgTokensPerLoop: null,
      tokensLastLoop: null
    }
  })
  expect(native.init).not.toHaveBeenCalled()
})

it('reduces two pages in one batch with the same report as the original model', async () => {
  const page = Array.from({ length: 1000 }, () => hit)
  const last = [{ ...hit, loopIndex: 2, remainingHp: 1 }]
  const db = reader(page, last)
  const batch = vi.fn((_rows: Float64Array, _slots: number) =>
    Float64Array.of(5005, 1000, 1, 1000, 0, 0, 0, 0, 0, 0, 0, 0)
  )
  native.probe.mockReturnValueOnce(batch)
  const stats = await db.read()
  expect(db.range.mock.calls).toEqual([
    [0, 999],
    [1000, 1999]
  ])
  expect(native.probe).toHaveBeenCalledWith('rotation_stats')
  expect(batch).toHaveBeenCalledTimes(1)
  const [rows, slots] = batch.mock.calls[0]!
  expect(slots).toBe(3)
  expect(rows.length).toBe(1001 * 6)
  expect(rows.slice(-6)).toEqual(Float64Array.of(0, 2, 0, 5, 1, NaN))
  expect(stats.Alpha__Legendary__1__0).toMatchObject({
    avgDamagePerHit: 5,
    avgTokensPerLoop: 1000,
    tokensLastLoop: 1000
  })
  for (const missingOrInvalid of [
    null,
    () => new Float64Array(1),
    () => new Float64Array(12).fill(NaN),
    () => {
      throw new Error('trap')
    }
  ]) {
    native.probe.mockReturnValueOnce(missingOrInvalid)
    expect(await reader(page, last).read()).toEqual(stats)
  }
})

it('discards a failed page and preserves independently successful siblings', async () => {
  const db = reader(
    Array.from({ length: 1000 }, () => hit),
    null
  )
  const fallback = (data: (typeof hit)[] | null) => ({
    ...db,
    data,
    error: data === null ? { code: 'failed' } : null
  })
  db.from
    .mockReturnValueOnce(db)
    .mockReturnValueOnce(db)
    .mockReturnValueOnce(fallback(null))
    .mockReturnValueOnce(fallback([{ ...hit, damageDealt: 9 }]))
    .mockReturnValueOnce(fallback([]))
  const stats = await db.read()
  expect(db.from).toHaveBeenCalledTimes(5)
  expect(stats.Alpha__Legendary__1__0).toMatchObject({
    bossHp: 100,
    avgDamagePerHit: null
  })
  expect(stats.Beta__Mythic__2__1?.avgDamagePerHit).toBe(9)
  expect(stats.Gamma__Mythic__2__2?.avgDamagePerHit).toBeNull()
})

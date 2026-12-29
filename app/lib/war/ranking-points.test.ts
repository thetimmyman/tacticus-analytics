import { afterEach, expect, it, vi } from 'vitest'
import {
  registerWasmSolver,
  type SolverWasmModule
} from '@tacticus/solver-core/wasmLoader'
import { rankBattles, rankingCaps } from './ranking-points'
import { buildPlayerRanking, type RankingBattleRow } from './war-ranking'
import { crossCheckZoneEvents } from './zone-chronology'

afterEach(() => registerWasmSolver(null))

const member: RankingBattleRow = {
  war_id: 'war',
  zone_id: 'zone',
  player_id: 'alpha',
  player_name: ' First ',
  is_guild_member: true,
  attempt_result: 'win',
  score_earned: 100
}

it('checks both sides once and sends only eligible numeric battles in one batch', () => {
  let reads = 0
  const npc = {
    unitId: 'templNpc1Initiate',
    get remainingHPAfter() {
      reads++
      return 1
    }
  }
  const rows = [
    { ...member, defender_units_json: [npc] },
    { ...member, player_name: 'Later', attempt_result: null, score_earned: 50 },
    { ...member, is_guild_member: false },
    { ...member, is_guild_member: null, zone_id: 'other' },
    { ...member, war_id: 'missing', attempt_result: 'loss' }
  ]
  const events = ['war', 'missing'].map((war_id) => ({
    war_id,
    zone_id: 'zone',
    event_type: 'zoneDestroyed'
  }))
  const failed: boolean[] = []
  const check = crossCheckZoneEvents(rows, events, failed)
  expect(check.incompleteWarIds).toEqual(['missing'])
  const excluded = [{ warId: 'missing', reason: 'incomplete' }]
  const batch = vi.fn(() => Float64Array.of(150, 1, 0, 0, 1, 0, 1, 0, 0))
  registerWasmSolver({
    solve_raid_assignments_json: String,
    war_ranking: batch
  })
  const result = rankBattles(rows, excluded, failed)
  expect(batch).toHaveBeenCalledExactlyOnceWith(
    Uint32Array.of(0, 0, 2, 0, 0, 4),
    Float64Array.of(100, 1, 50, 0),
    1,
    1
  )
  expect(reads).toBe(1)
  expect(result).toEqual(buildPlayerRanking(rows, excluded, rankingCaps(rows)))
})

it('reads 100 player keys once, preserving first labels and locale ties', () => {
  let keys = 0
  const rows = Array.from({ length: 100 }, (_, i) => ({
    ...member,
    get player_id() {
      keys++
      return i % 2 ? 'alpha' : 'Zulu'
    },
    player_name: i < 2 ? null : 'Later',
    attempt_result: 'loss'
  }))
  const expected = buildPlayerRanking(rows, [], rankingCaps(rows))
  keys = 0
  const totals = [5000, 50, 0, 0, 50, 0, 0, 0, 0]
  const batch = vi.fn(() => Float64Array.from([...totals, ...totals]))
  registerWasmSolver({
    solve_raid_assignments_json: String,
    war_ranking: batch
  })
  expect(rankBattles(rows, [], [])).toEqual(expected)
  expect(keys).toBe(100)
  expect(batch).toHaveBeenCalledTimes(1)
})

it('matches scalar mixed outcomes and falls back on a trap', () => {
  const rows = [
    { ...member, defender_units_json: Array(5).fill({ remainingHPBefore: 1 }) },
    {
      ...member,
      defender_units_json: [{ remainingHPBefore: 1 }],
      attacker_units_lost: 1
    },
    { ...member, defender_units_json: [{ unitId: 'templNpc1Initiate' }] },
    member,
    { ...member, defender_units_json: [{ remainingHPBefore: 0 }] }
  ]
  const expected = buildPlayerRanking(rows, [], rankingCaps(rows))
  const batch = vi.fn(() => Float64Array.of(500, 5.2, 1, 1, 0, 1, 0, 1, 1))
  registerWasmSolver({
    solve_raid_assignments_json: String,
    war_ranking: batch
  })
  expect(rankBattles(rows, [], [])).toEqual(expected)
  expect(batch).toHaveBeenCalledWith(
    Uint32Array.of(0, 0, 0, 0, 0, 1, 0, 0, 3, 0, 0, 5, 0, 0, 6),
    Float64Array.of(100, 2.5, 100, 1.45, 100, 1.25, 100, 0, 100, 0),
    1,
    1
  )
  batch.mockImplementationOnce(() => {
    throw new Error('trap')
  })
  expect(rankBattles(rows, [], [])).toEqual(expected)
})

it('packs eligible lineups once and preserves raw buff precedence and player ties', () => {
  let keys = 0
  const rows = Array.from({ length: 512 }, (_, i) => ({
    ...member,
    get player_id() {
      keys++
      return i % 2 ? 'alpha' : 'Zulu'
    },
    defender_units_json: [{ remainingHPBefore: 1 }, { remainingHPBefore: 0 }],
    raw_loki_data: {
      log: {
        attacker: { units: [{ remainingHPAfter: 0 }, {}] },
        buffs: [{ abilityId: 'EnvDefenderHealthBuff2' }, null]
      }
    },
    buffs: i % 4 < 2 ? null : []
  }))
  const expected = buildPlayerRanking(rows, [], rankingCaps(rows))
  keys = 0
  const result = [25600, 403.2, 0, 256, 0, 0, 0, 0, 0]
  const batch = vi.fn<NonNullable<SolverWasmModule['war_battle_ranking']>>(() =>
    Float64Array.from([...result, ...result])
  )
  registerWasmSolver({
    solve_raid_assignments_json: String,
    war_battle_ranking: batch
  })
  expect(rankBattles(rows, [], [])).toEqual(expected)
  expect(keys).toBe(512)
  expect(batch).toHaveBeenCalledTimes(1)
  const [indices, values, signals, wars, players] = batch.mock.calls[0]!
  expect([wars, players]).toEqual([1, 2])
  expect(indices.slice(0, 18)).toEqual(
    Uint32Array.of(0, 0, 2, 2, 4, 6, 0, 1, 2, 8, 10, 12, 0, 0, 2, 14, 16, 16)
  )
  expect(values.slice(0, 2)).toEqual(Float64Array.of(100, 0))
  expect(signals.slice(0, 6)).toEqual(Uint8Array.of(2, 1, 0, 1, 1, 0))
  batch.mockReturnValueOnce(Float64Array.of(0))
  expect(rankBattles(rows, [], [])).toEqual(expected)
})

import { describe, expect, it, vi } from 'vitest'
import { registerWasmSolver } from '@tacticus/solver-core/wasmLoader'

import {
  buildBossOverview,
  calculateAverageDamagePerHour,
  calculateBossCombatMetrics
} from '@/app/lib/dashboard/boss-metrics-model'

describe('boss metrics model', () => {
  it('batches duplicate hits once and falls back on malformed or trapped results', () => {
    const hit = {
      startedOn: '2025-11-02T01:30:00-04:00',
      completedOn: '2025-11-02T01:30:00-05:00',
      damageDealt: 3,
      remainingHp: 0
    }
    const rows = Array(256).fill(hit)
    const boss_hourly = vi.fn(
      (_rows: Float64Array) => new Float64Array([17.5, 1])
    )
    registerWasmSolver({ solve_raid_assignments_json: () => '', boss_hourly })
    try {
      expect(calculateAverageDamagePerHour([hit])).toBe(3)
      expect(boss_hourly).not.toHaveBeenCalled()
      const parse = vi.spyOn(Date, 'parse')
      try {
        expect(calculateAverageDamagePerHour(rows)).toBe(18)
        expect(parse).toHaveBeenCalledTimes(512)
      } finally {
        parse.mockRestore()
      }
      expect(boss_hourly).toHaveBeenCalledTimes(1)
      const packed = boss_hourly.mock.calls[0]![0]
      expect(packed).toHaveLength(256 * 7)
      expect(Array.from(packed.slice(-7))).toEqual([
        0,
        0,
        Date.UTC(2025, 10, 2, 5, 30),
        Date.UTC(2025, 10, 2, 6, 30),
        3,
        1,
        NaN
      ])
      boss_hourly.mockReturnValueOnce(new Float64Array([NaN, 1]))
      expect(calculateAverageDamagePerHour(rows)).toBe(768)
      boss_hourly.mockImplementationOnce(() => {
        throw new Error('trap')
      })
      expect(calculateAverageDamagePerHour(rows)).toBe(768)
      expect(
        calculateAverageDamagePerHour([...rows, { ...hit, damageDealt: 0.5 }])
      ).toBe(769)
      expect(boss_hourly).toHaveBeenCalledTimes(3)
    } finally {
      registerWasmSolver(null)
    }
  })

  it('normalizes snapshot fields into a display overview', () => {
    expect(
      buildBossOverview({
        boss_name: 'Mortarion',
        rarity: 'Mythic',
        set: 2,
        max_hp: 1_000,
        hp_remaining: 250,
        encounter_id: 7
      })
    ).toMatchObject({
      name: 'Mortarion',
      displayName: 'M3 Mortarion',
      rarity: 'Mythic',
      levelCode: 'M3',
      remainingHp: 250,
      hpPercentage: 25,
      encounterId: 7
    })
  })

  it('preserves fractional boss HP near zero and prime threshold boundaries', () => {
    expect(
      buildBossOverview({
        boss_name: 'Magnus',
        rarity: 'Legendary',
        set: 2,
        max_hp: 10_000,
        hp_remaining: 1,
        encounter_id: 0
      }).hpPercentage
    ).toBeCloseTo(0.01)

    expect(
      buildBossOverview({
        boss_name: 'First prime',
        rarity: 'Legendary',
        set: 2,
        max_hp: 10_000,
        hp_remaining: 2_501,
        encounter_id: 1
      }).hpPercentage
    ).toBeCloseTo(25.01)

    expect(
      buildBossOverview({
        boss_name: 'Second prime',
        rarity: 'Legendary',
        set: 2,
        max_hp: 10_000,
        hp_remaining: 700,
        encounter_id: 2
      }).hpPercentage
    ).toBe(7)
  })

  it('calculates current and previous loop combat metrics deterministically', () => {
    const metrics = calculateBossCombatMetrics(
      [
        {
          set: 0,
          loopIndex: 0,
          damageDealt: 60,
          maxHp: 100,
          remainingHp: 40,
          startedOn: '2026-01-01T00:00:00.000Z',
          completedOn: '2026-01-01T00:10:00.000Z'
        },
        {
          set: 0,
          loopIndex: 0,
          damageDealt: 40,
          maxHp: 100,
          remainingHp: 0,
          startedOn: '2026-01-01T00:20:00.000Z',
          completedOn: '2026-01-01T00:30:00.000Z'
        },
        {
          set: 0,
          loopIndex: 1,
          damageDealt: 25,
          maxHp: 100,
          remainingHp: 75,
          startedOn: '2026-01-01T01:00:00.000Z',
          completedOn: '2026-01-01T01:10:00.000Z'
        }
      ],
      Date.parse('2026-01-01T01:12:00.000Z')
    )

    expect(metrics).toMatchObject({
      currentLoopIndex: 1,
      currentBattleCount: 1,
      currentElapsedMs: 12 * 60 * 1000,
      previousLoopDurationMs: 30 * 60 * 1000,
      previousLoopTokens: 2,
      averageTokensToKill: 2,
      averageDamagePerHit: 125 / 3
    })
  })

  it('averages only defeated loops with measurable durations', () => {
    expect(
      calculateAverageDamagePerHour([
        {
          Name: 'Boss',
          rarity: 'Legendary',
          set: 0,
          encounterId: 0,
          loopIndex: 0,
          damageDealt: 100,
          maxHp: 100,
          remainingHp: 0,
          startedOn: '2026-01-01T00:00:00.000Z',
          completedOn: '2026-01-01T00:30:00.000Z'
        },
        {
          Name: 'Boss',
          rarity: 'Legendary',
          set: 0,
          encounterId: 0,
          loopIndex: 1,
          damageDealt: 50,
          maxHp: 100,
          remainingHp: 50,
          startedOn: '2026-01-01T01:00:00.000Z',
          completedOn: '2026-01-01T01:30:00.000Z'
        }
      ])
    ).toBe(200)
  })
})

describe('encounter loop batch', () => {
  it('accepts a valid summary without re-parsing the history', () => {
    const startedOn = '2025-01-01T00:00:00Z'
    const time = Date.parse(startedOn)
    const rows = Array(512).fill({ startedOn, damageDealt: 2, remainingHp: 0 })
    const expected = calculateBossCombatMetrics(rows, time)
    const boss_loops = vi.fn(
      (_input: Float64Array) =>
        new Float64Array([0, 0, 1, 512, time, time, 1, 1024])
    )
    registerWasmSolver({ solve_raid_assignments_json: () => '', boss_loops })
    const parse = vi.spyOn(Date, 'parse')
    try {
      expect(calculateBossCombatMetrics(rows, time)).toEqual(expected)
      expect(parse).toHaveBeenCalledTimes(512)
      expect(boss_loops).toHaveBeenCalledTimes(1)
      expect(Array.from(boss_loops.mock.calls[0]![0].slice(-7))).toEqual([
        0,
        0,
        time,
        time,
        2,
        0,
        NaN
      ])
    } finally {
      parse.mockRestore()
      registerWasmSolver(null)
    }
  })
  it('uses one batch for a large history and retries invalid output locally', () => {
    const hit = { damageDealt: 3, maxHp: 0, loopIndex: 2, set: 1 }
    const rows = Array(512).fill(hit)
    const expected = calculateBossCombatMetrics(rows)
    expect(expected?.averageTokensToKill).toBe(512)
    const boss_loops = vi.fn(
      (_rows: Float64Array) =>
        new Float64Array([1, 2, 2, 511, NaN, NaN, 1, 1533])
    )
    registerWasmSolver({ solve_raid_assignments_json: () => '', boss_loops })
    try {
      calculateBossCombatMetrics(rows.slice(1))
      expect(boss_loops).not.toHaveBeenCalled()
      expect(calculateBossCombatMetrics(rows)).toEqual(expected)
      expect(boss_loops).toHaveBeenCalledTimes(1)
      boss_loops.mockImplementation(() => {
        throw new Error('trap')
      })
      expect(calculateBossCombatMetrics(rows)).toEqual(expected)
      expect(
        calculateBossCombatMetrics([...rows, { ...hit, damageDealt: 0.5 }])
          ?.averageTokensToKill
      ).toBe(513)
      expect(boss_loops).toHaveBeenCalledTimes(2)
    } finally {
      registerWasmSolver(null)
    }
  })
})

import { describe, expect, it, vi } from 'vitest'

vi.mock('server-only', () => ({}))

import type { TypedSupabaseClient } from '@tacticus/app-core/types'
import type { SeasonRotationSnapshot } from '@/app/lib/loki/rotation-cache'
import type { ProgressionConfig } from '@/app/lib/boss-assignments/progression-config-shared'
import { computeRemainingBossSequence } from '@/app/lib/boss-assignments/season-sequence'
import type { BossHpData } from '@/app/lib/boss-assignments/season-planner/boss-hp'
import { buildPlanFromNowSnapshot } from '@/app/lib/boss-assignments/season-planner/snapshot'

const PROGRESSION_CONFIG: ProgressionConfig = {
  firstPassSequence: ['L1', 'L2', 'M1', 'M2'],
  loopSequence: ['M1', 'M2'],
  loopStartStage: 'M1',
  gameVersion: 'test'
}

const BOSS_HP_DATA: BossHpData = {
  legendary: { L1: 2_000_000, L2: 2_500_000 },
  mythic: { M1: 4_000_000, M2: 5_000_000 },
  byBossName: {
    ScreamerKiller_L1: 2_000_000,
    Mortarion_L2: 2_500_000,
    Szarekh_M1: 4_000_000,
    Magnus_M2: 5_000_000
  },
  primes: {
    ScreamerKiller_L1: 500_000,
    ScreamerKiller_prime2_L1: 600_000,
    Mortarion_L2: 700_000,
    Szarekh_M1: 900_000,
    Magnus_M2: 1_000_000
  }
}

const ROTATION_SNAPSHOT = {
  seasonNumber: 99,
  currentConfigId: 'test_config_1',
  currentBosses: [
    {
      boss_name: 'ScreamerKiller',
      canonical: 'ScreamerKiller',
      rarity: 'Legendary',
      set: 0,
      encounter_id: 0
    },
    {
      boss_name: 'PrimeOne',
      canonical: 'PrimeOne',
      rarity: 'Legendary',
      set: 0,
      encounter_id: 1
    },
    {
      boss_name: 'PrimeTwo',
      canonical: 'PrimeTwo',
      rarity: 'Legendary',
      set: 0,
      encounter_id: 2
    },
    {
      boss_name: 'Mortarion',
      canonical: 'Mortarion',
      rarity: 'Legendary',
      set: 1,
      encounter_id: 0
    },
    {
      boss_name: 'Szarekh',
      canonical: 'Szarekh',
      rarity: 'Mythic',
      set: 0,
      encounter_id: 0
    },
    {
      boss_name: 'Magnus',
      canonical: 'Magnus',
      rarity: 'Mythic',
      set: 1,
      encounter_id: 0
    }
  ]
} as unknown as SeasonRotationSnapshot

interface MockStatusRow {
  boss_name: string | null
  rarity: string | null
  set: number | null
  encounter_id: number | null
  max_hp: number | null
  remaining_hp: number | null
  loop_index: number | null
  completed_on: string | null
}

function makeRpcSupabase(
  rows: MockStatusRow[],
  primeQueryRows: Record<number, unknown[]> = {}
): { client: TypedSupabaseClient; fromSpy: ReturnType<typeof vi.fn> } {
  const fromSpy = vi.fn(() => {
    let encounterId = 0
    const builder = {
      select: vi.fn().mockReturnThis(),
      eq: vi.fn((col: string, val: unknown) => {
        if (col === 'encounterId' && typeof val === 'number') {
          encounterId = val
        }
        return builder
      }),
      in: vi.fn().mockReturnThis(),
      lte: vi.fn().mockReturnThis(),
      order: vi.fn().mockReturnThis(),
      limit: vi.fn(async () => ({
        data: primeQueryRows[encounterId] ?? [],
        error: null
      }))
    }
    return builder
  })

  const client = {
    rpc: vi.fn(async () => ({ data: rows, error: null })),
    from: fromSpy
  } as unknown as TypedSupabaseClient

  return { client, fromSpy }
}

describe('buildPlanFromNowSnapshot pre-ladder and fail-closed stage handling', () => {
  it.each([
    ['Common', 0, 'C1'],
    ['Uncommon', 3, 'U4'],
    ['Rare', 2, 'R3'],
    ['Epic', 4, 'E5']
  ])(
    'seeds from the first ladder stage when a cleared %s boss (set %i -> %s) precedes the ladder',
    async (rarity, set, expectedObserved) => {
      const { client, fromSpy } = makeRpcSupabase([
        {
          boss_name: 'PreLadderBoss',
          rarity,
          set,
          encounter_id: 0,
          max_hp: 150_000,
          remaining_hp: null,
          loop_index: null,
          completed_on: '2026-01-01T12:00:00Z'
        }
      ])

      const snapshot = await buildPlanFromNowSnapshot({
        supabase: client,
        guildCode: 'TEST_GUILD',
        season: '99',
        seasonId: 'test_config_1',
        snapshotAt: '2026-01-01T12:05:00Z',
        bossHpData: BOSS_HP_DATA,
        rotationSnapshot: ROTATION_SNAPSHOT,
        progressionConfig: PROGRESSION_CONFIG
      })

      expect(snapshot.stageCode).toBe('L1')
      expect(snapshot.loopIndex).toBe(0)
      expect(snapshot.advancedStage).toBe(false)
      expect(snapshot.encounters.main.bossName).toBe('ScreamerKiller')
      expect(snapshot.encounters.main.maxHp).toBe(2_000_000)
      expect(snapshot.encounters.main.remainingHp).toBe(2_000_000)
      expect(snapshot.encounters.main.seededFromMax).toBe(true)
      expect(snapshot.encounters.main.confidence).toBe('low')
      expect(snapshot.encounters.prime1.remainingHp).toBe(500_000)
      expect(snapshot.encounters.prime2.remainingHp).toBe(600_000)
      expect(snapshot.warnings).toEqual(
        expect.arrayContaining([
          expect.stringContaining(expectedObserved),
          expect.stringContaining('L1')
        ])
      )
      expect(fromSpy).not.toHaveBeenCalled()

      const sequence = computeRemainingBossSequence({
        progressionConfig: PROGRESSION_CONFIG,
        currentStageCode: snapshot.stageCode,
        currentLoopIndex: snapshot.loopIndex,
        seasonBosses: ROTATION_SNAPSHOT.currentBosses,
        bossHpData: BOSS_HP_DATA,
        guildAvgDamage: 250_000,
        currentStageHp: {
          mainRemainingHp: snapshot.encounters.main.remainingHp,
          prime1RemainingHp: snapshot.encounters.prime1.remainingHp,
          prime2RemainingHp: snapshot.encounters.prime2.remainingHp
        },
        maxStages: 4
      })
      expect(sequence.map((entry) => entry.stageCode)).toEqual([
        'L1',
        'L2',
        'M1',
        'M2'
      ])
    }
  )

  it('seeds from the first ladder stage when an in-progress pre-ladder boss is observed via as-of queries', async () => {
    const { client } = makeRpcSupabase([], {
      0: [
        {
          Name: 'PreLadderBoss',
          rarity: 'Epic',
          set: 3,
          loopIndex: 0,
          maxHp: 300_000,
          remainingHp: 120_000,
          encounterId: 0,
          startedOn: '2026-01-01T11:55:00Z',
          completedOn: '2026-01-01T12:00:00Z',
          timestamp: '2026-01-01T12:00:00Z'
        }
      ]
    })

    const snapshot = await buildPlanFromNowSnapshot({
      supabase: client,
      guildCode: 'TEST_GUILD',
      season: '99',
      seasonId: 'test_config_1',
      snapshotAt: '2026-01-01T12:05:00Z',
      bossHpData: BOSS_HP_DATA,
      rotationSnapshot: ROTATION_SNAPSHOT,
      progressionConfig: PROGRESSION_CONFIG,
      preferAsOfStatus: true
    })

    expect(snapshot.stageCode).toBe('L1')
    expect(snapshot.loopIndex).toBe(0)
    expect(snapshot.encounters.main.remainingHp).toBe(2_000_000)
    expect(snapshot.encounters.main.seededFromMax).toBe(true)
    expect(snapshot.warnings).toEqual(
      expect.arrayContaining([expect.stringContaining('E4')])
    )
  })

  it.each([
    ['null set', null],
    ['NaN set', Number.NaN],
    ['Infinite set', Number.POSITIVE_INFINITY]
  ])(
    'seeds from the first ladder stage at full HP when a pre-ladder row has %s',
    async (_label, badSet) => {
      const { client, fromSpy } = makeRpcSupabase([
        {
          boss_name: 'PreLadderBoss',
          rarity: 'Epic',
          set: badSet,
          encounter_id: 0,
          max_hp: 150_000,
          remaining_hp: 40_000,
          loop_index: 0,
          completed_on: '2026-01-01T12:00:00Z'
        }
      ])

      const snapshot = await buildPlanFromNowSnapshot({
        supabase: client,
        guildCode: 'TEST_GUILD',
        season: '99',
        seasonId: 'test_config_1',
        snapshotAt: '2026-01-01T12:05:00Z',
        bossHpData: BOSS_HP_DATA,
        rotationSnapshot: ROTATION_SNAPSHOT,
        progressionConfig: PROGRESSION_CONFIG
      })

      expect(snapshot.stageCode).toBe('L1')
      expect(snapshot.loopIndex).toBe(0)
      expect(snapshot.advancedStage).toBe(false)
      expect(snapshot.encounters.main.bossName).toBe('ScreamerKiller')
      expect(snapshot.encounters.main.remainingHp).toBe(2_000_000)
      expect(snapshot.encounters.main.seededFromMax).toBe(true)
      expect(snapshot.encounters.main.confidence).toBe('low')
      expect(snapshot.warnings).toEqual(
        expect.arrayContaining([
          expect.stringContaining('Epic'),
          expect.stringContaining('L1')
        ])
      )
      expect(fromSpy).not.toHaveBeenCalled()
    }
  )

  it('advances normally when a Legendary ladder boss is fully cleared', async () => {
    const { client } = makeRpcSupabase(
      [
        {
          boss_name: 'ScreamerKiller',
          rarity: 'Legendary',
          set: 0,
          encounter_id: 0,
          max_hp: 2_000_000,
          remaining_hp: null,
          loop_index: null,
          completed_on: '2026-01-01T12:00:00Z'
        }
      ],
      {
        1: [
          {
            Name: 'PrimeOne',
            rarity: 'Legendary',
            set: 0,
            loopIndex: 0,
            maxHp: 500_000,
            remainingHp: 0,
            encounterId: 1,
            startedOn: '2026-01-01T11:50:00Z',
            completedOn: '2026-01-01T11:55:00Z',
            timestamp: '2026-01-01T11:55:00Z'
          }
        ],
        2: [
          {
            Name: 'PrimeTwo',
            rarity: 'Legendary',
            set: 0,
            loopIndex: 0,
            maxHp: 600_000,
            remainingHp: 0,
            encounterId: 2,
            startedOn: '2026-01-01T11:50:00Z',
            completedOn: '2026-01-01T11:55:00Z',
            timestamp: '2026-01-01T11:55:00Z'
          }
        ]
      }
    )

    const snapshot = await buildPlanFromNowSnapshot({
      supabase: client,
      guildCode: 'TEST_GUILD',
      season: '99',
      seasonId: 'test_config_1',
      snapshotAt: '2026-01-01T12:05:00Z',
      bossHpData: BOSS_HP_DATA,
      rotationSnapshot: ROTATION_SNAPSHOT,
      progressionConfig: PROGRESSION_CONFIG
    })

    expect(snapshot.stageCode).toBe('L2')
    expect(snapshot.loopIndex).toBe(0)
    expect(snapshot.advancedStage).toBe(true)
    expect(snapshot.encounters.main.bossName).toBe('Mortarion')
    expect(snapshot.warnings).toEqual([])
  })

  it('still fails closed when a cleared Legendary/Mythic stage is absent from the progression config', async () => {
    const { client } = makeRpcSupabase([
      {
        boss_name: 'UnknownMythic',
        rarity: 'Mythic',
        set: 2,
        encounter_id: 0,
        max_hp: 6_000_000,
        remaining_hp: null,
        loop_index: null,
        completed_on: '2026-01-01T12:00:00Z'
      }
    ])

    await expect(
      buildPlanFromNowSnapshot({
        supabase: client,
        guildCode: 'TEST_GUILD',
        season: '99',
        seasonId: 'test_config_1',
        snapshotAt: '2026-01-01T12:05:00Z',
        bossHpData: BOSS_HP_DATA,
        rotationSnapshot: ROTATION_SNAPSHOT,
        progressionConfig: PROGRESSION_CONFIG
      })
    ).rejects.toThrow(
      'Stage M3 is absent from the progression sequence for loop 0'
    )
  })

  it('still fails closed when a cleared stage on loop >= 1 is absent from loopSequence', async () => {
    const { client } = makeRpcSupabase([
      {
        boss_name: 'PreLadderBoss',
        rarity: 'Epic',
        set: 4,
        encounter_id: 0,
        max_hp: 150_000,
        remaining_hp: null,
        loop_index: 1,
        completed_on: '2026-01-01T12:00:00Z'
      }
    ])

    await expect(
      buildPlanFromNowSnapshot({
        supabase: client,
        guildCode: 'TEST_GUILD',
        season: '99',
        seasonId: 'test_config_1',
        snapshotAt: '2026-01-01T12:05:00Z',
        bossHpData: BOSS_HP_DATA,
        rotationSnapshot: ROTATION_SNAPSHOT,
        progressionConfig: PROGRESSION_CONFIG
      })
    ).rejects.toThrow(
      'Stage E5 is absent from the progression sequence for loop 1'
    )
  })

  it('respects a progression config that explicitly includes an Epic stage', async () => {
    const customConfig: ProgressionConfig = {
      firstPassSequence: ['E5', 'L1', 'L2'],
      loopSequence: ['L1', 'L2'],
      loopStartStage: 'L1',
      gameVersion: 'custom'
    }
    const { client } = makeRpcSupabase([
      {
        boss_name: 'EpicFinalBoss',
        rarity: 'Epic',
        set: 4,
        encounter_id: 0,
        max_hp: 150_000,
        remaining_hp: null,
        loop_index: null,
        completed_on: '2026-01-01T12:00:00Z'
      }
    ])

    const snapshot = await buildPlanFromNowSnapshot({
      supabase: client,
      guildCode: 'TEST_GUILD',
      season: '99',
      seasonId: 'test_config_1',
      snapshotAt: '2026-01-01T12:05:00Z',
      bossHpData: BOSS_HP_DATA,
      rotationSnapshot: ROTATION_SNAPSHOT,
      progressionConfig: customConfig
    })

    expect(snapshot.stageCode).toBe('L1')
    expect(snapshot.advancedStage).toBe(true)
    expect(snapshot.warnings).toEqual([])
  })
})

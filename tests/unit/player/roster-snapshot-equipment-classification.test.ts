/**
 * @vitest-environment node
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { promises as fs } from 'node:fs'
import type { AnyUnit } from '@/app/lib/player/roster-sync'

const mockLogger = vi.hoisted(() => ({
  info: vi.fn(),
  warn: vi.fn(),
  error: vi.fn(),
  debug: vi.fn()
}))

vi.mock('@/app/lib/logging', () => ({
  createComponentLogger: () => mockLogger
}))

vi.mock('@/app/(dashboard)/roster/utils/roster-helpers', () => ({
  getRankName: () => 'Stone 1',
  getRarityFromProgressionIndex: () => 'Common'
}))

const observation = {
  playerMappingId: 42,
  attemptId: '00000000-0000-4000-8000-000000000011',
  observedAt: '2026-01-01T00:00:00.000Z'
}
const owner = '00000000-0000-4000-8000-000000000012'

interface SubmittedRow {
  hero_mapping_id: number
  crit_item_id: string | null
  crit_item_level: number | null
  defensive_item_id: string | null
  defensive_item_level: number | null
  booster_item_id: string | null
  booster_item_level: number | null
}

function createSupabaseClient(
  mappings: Array<{ id: number; unit_id: string }>
) {
  const rpc = vi.fn(
    (
      _name: string,
      args: {
        p_rows: SubmittedRow[]
        p_player_power: number | null
        p_complete: boolean
      }
    ) => ({
      abortSignal: async () => ({
        data: {
          status: 'applied',
          upserted: args.p_rows.length,
          playerPowerUpdated: args.p_player_power !== null,
          unchanged: false,
          complete: args.p_complete
        },
        error: null
      })
    })
  )
  const from = vi.fn((table: string) => {
    if (table !== 'hero_mappings') {
      throw new Error(`Unexpected direct write to ${table}`)
    }
    return {
      select: () => ({
        in: async () => ({
          data: mappings,
          error: null
        })
      })
    }
  })
  return { rpc, from }
}

async function importFreshRosterSync() {
  vi.resetModules()
  return import('@/app/lib/player/roster-sync')
}

describe('persistRosterSnapshot equipment classification precedence', () => {
  beforeEach(() => {
    mockLogger.warn.mockClear()
    mockLogger.error.mockClear()
  })

  it.each([
    {
      label: 'missing itemType before explicit itemType',
      units: [
        {
          id: 'synthetic-unit-a',
          items: [{ id: 'R_Crit_SyntheticExplicitOverride', level: 3 }]
        },
        {
          id: 'synthetic-unit-b',
          items: [
            {
              id: 'R_Crit_SyntheticExplicitOverride',
              level: 5,
              itemType: 'I_Defensive'
            }
          ]
        }
      ] as AnyUnit[]
    },
    {
      label: 'explicit itemType before missing itemType',
      units: [
        {
          id: 'synthetic-unit-b',
          items: [
            {
              id: 'R_Crit_SyntheticExplicitOverride',
              level: 5,
              itemType: 'I_Defensive'
            }
          ]
        },
        {
          id: 'synthetic-unit-a',
          items: [{ id: 'R_Crit_SyntheticExplicitOverride', level: 3 }]
        }
      ] as AnyUnit[]
    }
  ])(
    'preserves explicitly supplied itemType over prefix fallback ($label)',
    async ({ units }) => {
      const { persistRosterSnapshot } = await importFreshRosterSync()
      const supabase = createSupabaseClient([
        { id: 101, unit_id: 'synthetic-unit-a' },
        { id: 102, unit_id: 'synthetic-unit-b' }
      ])

      const receipt = await persistRosterSnapshot(
        owner,
        units,
        [],
        supabase as never,
        42,
        { observation }
      )

      expect(receipt).toMatchObject({ complete: true, upserted: 2 })
      const rpcArgs = supabase.rpc.mock.calls[0]?.[1]
      expect(rpcArgs?.p_complete).toBe(true)

      const rowByHeroId = new Map(
        (rpcArgs?.p_rows ?? []).map((row) => [row.hero_mapping_id, row])
      )
      expect(rowByHeroId.get(101)).toMatchObject({
        crit_item_id: null,
        crit_item_level: null,
        defensive_item_id: 'R_Crit_SyntheticExplicitOverride',
        defensive_item_level: 3,
        booster_item_id: null,
        booster_item_level: null
      })
      expect(rowByHeroId.get(102)).toMatchObject({
        crit_item_id: null,
        crit_item_level: null,
        defensive_item_id: 'R_Crit_SyntheticExplicitOverride',
        defensive_item_level: 5,
        booster_item_id: null,
        booster_item_level: null
      })
      expect(mockLogger.warn).not.toHaveBeenCalled()
    }
  )

  it.each([
    'R_Crit_',
    'I_Crit_',
    'R_Block_',
    'R_Defensive_',
    'R_Booster_Crit_',
    'R_Booster_Block_',
    'R_Crit_   ',
    'R_Crit__'
  ])(
    'rejects bare equipment prefix %s as an incomplete snapshot',
    async (barePrefix) => {
      const { persistRosterSnapshot } = await importFreshRosterSync()
      const supabase = createSupabaseClient([
        { id: 101, unit_id: 'synthetic-unit-a' }
      ])

      const receipt = await persistRosterSnapshot(
        owner,
        [{ id: 'synthetic-unit-a', items: [{ id: barePrefix, level: 4 }] }],
        [],
        supabase as never,
        42,
        { observation }
      )

      expect(receipt).toMatchObject({ complete: false, upserted: 0 })
      expect(supabase.rpc).toHaveBeenCalledWith(
        'persist_player_roster_snapshot',
        expect.objectContaining({
          p_complete: false,
          p_rows: []
        })
      )
    }
  )

  it('rejects an unknown non-canonical equipment ID as incomplete', async () => {
    const { persistRosterSnapshot } = await importFreshRosterSync()
    const supabase = createSupabaseClient([
      { id: 101, unit_id: 'synthetic-unit-a' }
    ])

    const receipt = await persistRosterSnapshot(
      owner,
      [
        {
          id: 'synthetic-unit-a',
          items: [{ id: 'synthetic-unknown-item', level: 4 }]
        }
      ],
      [],
      supabase as never,
      42,
      { observation }
    )

    expect(receipt).toMatchObject({ complete: false, upserted: 0 })
    expect(supabase.rpc).toHaveBeenCalledWith(
      'persist_player_roster_snapshot',
      expect.objectContaining({
        p_complete: false,
        p_rows: []
      })
    )
  })

  it('classifies a canonical uncatalogued ID via prefix fallback when no explicit type is supplied', async () => {
    const { persistRosterSnapshot } = await importFreshRosterSync()
    const supabase = createSupabaseClient([
      { id: 101, unit_id: 'synthetic-unit-a' }
    ])

    const receipt = await persistRosterSnapshot(
      owner,
      [
        {
          id: 'synthetic-unit-a',
          items: [{ id: 'R_Crit_SyntheticUncataloguedRelic', level: 7 }]
        }
      ],
      [],
      supabase as never,
      42,
      { observation }
    )

    expect(receipt).toMatchObject({ complete: true, upserted: 1 })
    const rpcArgs = supabase.rpc.mock.calls[0]?.[1]
    expect(rpcArgs?.p_complete).toBe(true)
    expect(rpcArgs?.p_rows).toEqual([
      expect.objectContaining({
        hero_mapping_id: 101,
        crit_item_id: 'R_Crit_SyntheticUncataloguedRelic',
        crit_item_level: 7,
        defensive_item_id: null,
        defensive_item_level: null,
        booster_item_id: null,
        booster_item_level: null
      })
    ])
  })

  it('applies fallback only to unresolved IDs when a snapshot also resolves repeated IDs explicitly later', async () => {
    const { persistRosterSnapshot } = await importFreshRosterSync()
    const supabase = createSupabaseClient([
      { id: 101, unit_id: 'synthetic-unit-a' },
      { id: 102, unit_id: 'synthetic-unit-b' }
    ])

    const receipt = await persistRosterSnapshot(
      owner,
      [
        {
          id: 'synthetic-unit-a',
          items: [
            { id: 'R_Crit_SyntheticExplicitOverride', level: 2 },
            { id: 'R_Booster_Crit_SyntheticFallbackOnly', level: 8 }
          ]
        },
        {
          id: 'synthetic-unit-b',
          items: [
            {
              id: 'R_Crit_SyntheticExplicitOverride',
              level: 5,
              itemType: 'I_Defensive'
            }
          ]
        }
      ],
      [],
      supabase as never,
      42,
      { observation }
    )

    expect(receipt).toMatchObject({ complete: true, upserted: 2 })
    const rpcArgs = supabase.rpc.mock.calls[0]?.[1]
    const rowByHeroId = new Map(
      (rpcArgs?.p_rows ?? []).map((row) => [row.hero_mapping_id, row])
    )
    expect(rowByHeroId.get(101)).toMatchObject({
      crit_item_id: null,
      defensive_item_id: 'R_Crit_SyntheticExplicitOverride',
      defensive_item_level: 2,
      booster_item_id: 'R_Booster_Crit_SyntheticFallbackOnly',
      booster_item_level: 8
    })
    expect(rowByHeroId.get(102)).toMatchObject({
      crit_item_id: null,
      defensive_item_id: 'R_Crit_SyntheticExplicitOverride',
      defensive_item_level: 5,
      booster_item_id: null
    })
    expect(mockLogger.warn).toHaveBeenCalledTimes(1)
    expect(mockLogger.warn).toHaveBeenCalledWith(
      {
        itemId: 'R_Booster_Crit_SyntheticFallbackOnly',
        inferredType: 'I_Booster_Crit'
      },
      expect.stringContaining('no usable type in items.json')
    )
  })

  it('preserves explicit bundled catalog itemType over a conflicting prefix', async () => {
    const readSpy = vi.spyOn(fs, 'readFile').mockResolvedValueOnce(
      JSON.stringify({
        R_Crit_SyntheticCatalogDisagreement: { itemType: 'I_Defensive' }
      })
    )
    try {
      const { persistRosterSnapshot } = await importFreshRosterSync()
      const supabase = createSupabaseClient([
        { id: 101, unit_id: 'synthetic-unit-a' }
      ])

      const receipt = await persistRosterSnapshot(
        owner,
        [
          {
            id: 'synthetic-unit-a',
            items: [{ id: 'R_Crit_SyntheticCatalogDisagreement', level: 6 }]
          }
        ],
        [],
        supabase as never,
        42,
        { observation }
      )

      expect(receipt).toMatchObject({ complete: true, upserted: 1 })
      const rpcArgs = supabase.rpc.mock.calls[0]?.[1]
      expect(rpcArgs?.p_rows).toEqual([
        expect.objectContaining({
          hero_mapping_id: 101,
          crit_item_id: null,
          crit_item_level: null,
          defensive_item_id: 'R_Crit_SyntheticCatalogDisagreement',
          defensive_item_level: 6,
          booster_item_id: null,
          booster_item_level: null
        })
      ])
      expect(mockLogger.warn).not.toHaveBeenCalled()
    } finally {
      readSpy.mockRestore()
    }
  })

  it('fails closed when items.json cannot be loaded even for canonical IDs', async () => {
    const readSpy = vi
      .spyOn(fs, 'readFile')
      .mockRejectedValueOnce(new Error('ENOENT'))
    try {
      const { persistRosterSnapshot } = await importFreshRosterSync()
      const supabase = createSupabaseClient([
        { id: 101, unit_id: 'synthetic-unit-a' }
      ])

      const receipt = await persistRosterSnapshot(
        owner,
        [
          {
            id: 'synthetic-unit-a',
            items: [{ id: 'R_Crit_SyntheticUncataloguedRelic', level: 7 }]
          }
        ],
        [],
        supabase as never,
        42,
        { observation }
      )

      expect(receipt).toMatchObject({ complete: false, upserted: 0 })
      expect(supabase.rpc).toHaveBeenCalledWith(
        'persist_player_roster_snapshot',
        expect.objectContaining({
          p_complete: false,
          p_rows: []
        })
      )
    } finally {
      readSpy.mockRestore()
    }
  })
})

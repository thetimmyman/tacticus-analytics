import { describe, expect, it } from 'vitest'
import { buildSeasonalBossHubData } from '@/app/(dashboard)/boss-playbooks/seasonal-hub-utils'
import type { PlaybooksData } from '@/app/(dashboard)/boss-playbooks/types'
import type { SeasonLineupEntry } from '@/app/lib/loki/season-configs'

const playbooks: PlaybooksData = {
  version: 'test',
  generatedAt: '2026-08-16T00:00:00.000Z',
  featureName: 'boss_playbooks',
  premium: false,
  bosses: [
    {
      id: 'magnus',
      name: 'Magnus the Red',
      faction: 'Thousand Sons',
      bannedFaction: 'ThousandSons',
      turnLimit: 5,
      movement: 3,
      encounterMix: { boss: 1, crystal: 1 },
      boards: ['GB_Magnus_01'],
      playbook: 'magnus-playbook.md',
      threats: [],
      keyThresholds: [],
      cooldowns: [],
      coreMechanic: 'test'
    }
  ]
}

const lineup: SeasonLineupEntry = {
  season: 103,
  configId: 'test-config',
  configVersion: 'test-version',
  capturedAt: '2026-08-16T00:00:00.000Z',
  encounters: [
    {
      rarityIndex: 5,
      set: 0,
      encounterIndex: 0,
      encounterType: 'Boss',
      bossType: 'Magnus',
      unitId: 'GuildBoss9Boss1ThousMagnus:23',
      boardId: 'GB_Magnus_01'
    },
    {
      rarityIndex: 5,
      set: 0,
      encounterIndex: 1,
      encounterType: 'Crystal',
      bossType: 'Magnus',
      unitId: 'GuildBoss9MiniBoss1ThousAbraxas:23',
      boardId: 'GB_Magnus_support_01'
    }
  ]
}

const replay = (
  id: string,
  patch: Partial<{
    damage: number
    encounter_role: string
    map_id: string
    is_featured: boolean
  }> = {}
) => ({
  id,
  boss_id: 'magnus',
  title: 'Magnus replay',
  difficulty: null,
  rarity_set: 'M1',
  map_id: patch.map_id ?? 'GB_Magnus_01',
  damage: patch.damage ?? 1_000_000,
  units: ['Eldryon', 'Ahriman'],
  season: 103,
  is_featured: patch.is_featured ?? false,
  created_at: '2026-08-16T00:00:00.000Z',
  video_type: 'youtube',
  video_url: 'https://youtu.be/example',
  visibility: 'public',
  tags: [],
  encounter_role: patch.encounter_role ?? 'boss'
})

describe('seasonal hub replay projection', () => {
  it('separates encounter roles, caps display rows, and keeps the full count', () => {
    const mainRows = Array.from({ length: 7 }, (_, index) =>
      replay(`main-${index}`, { damage: 1_000_000 + index })
    )
    const side = replay('side', {
      damage: 2_000_000,
      encounter_role: 'prime',
      map_id: 'GB_Magnus_support_01'
    })

    const data = buildSeasonalBossHubData({
      lineup,
      playbooks,
      replays: [...mainRows, side],
      mapImageUrlsByBoardId: {}
    })
    const card = data.groups[0]?.cards[0]

    expect(card?.mainEncounter.replayCount).toBe(7)
    expect(card?.mainEncounter.availableReplayCount).toBe(7)
    expect(card?.mainEncounter.topReplays).toHaveLength(5)
    expect(card?.sideEncounters[0]?.topReplays.map(({ id }) => id)).toEqual([
      'side'
    ])
    expect(card?.mainEncounter).not.toHaveProperty('bestClusterReplays')
  })
})

it('reads each boss and timestamp once across repeated encounter scans', () => {
  let bosses = 0
  let stamps = 0
  const replays = Array.from({ length: 2500 }, (_, i) => ({
    ...replay(String(i)),
    get boss_id() {
      bosses++
      return i % 2 ? 'Magnus the Red' : 'magnus'
    },
    get created_at() {
      stamps++
      return 'invalid'
    }
  }))
  const card = buildSeasonalBossHubData({
    lineup,
    playbooks,
    replays,
    mapImageUrlsByBoardId: {},
    guildPinnedReplayIdsByKey: { 'magnus|boss': '2499' }
  }).groups[0]!.cards[0]!
  expect(card.replayCount).toBe(2500)
  expect(card.topReplays.map((r) => r.id)).toEqual(['2499', '0', '1', '2', '3'])
  expect({ bosses, stamps }).toEqual({ bosses: 2500, stamps: 2500 })
})

it('keeps exact board vetoes, role precedence, numeric maps and incomplete rows', () => {
  const partial = {
    ...replay('partial'),
    title: null,
    units: null,
    damage: null,
    created_at: null,
    encounter_role: null
  }
  const card = buildSeasonalBossHubData({
    lineup,
    playbooks,
    mapImageUrlsByBoardId: {},
    replays: [
      partial,
      { ...partial, id: 'unknown', boss_id: null },
      {
        ...partial,
        id: 'wrong',
        map_id: 'GB_Other_01',
        encounter_role: 'boss'
      },
      { ...partial, id: 'weak', map_id: 'Map 01' },
      { ...partial, id: 'side', map_id: 'Map 01', tags: ['prime'] },
      {
        ...partial,
        id: 'edited',
        map_id: 'Map 01',
        tags: ['prime'],
        encounter_role: 'boss'
      },
      { ...partial, id: 'wrong-role', encounter_role: 'prime' }
    ]
  }).groups[0].cards[0]
  expect(card.topReplays.map((r) => r.id)).toEqual(['partial', 'edited'])
  expect(card.topReplays[0]).toMatchObject({
    title: 'Replay',
    units: [],
    damage: null
  })
  expect(card.sideEncounters[0].topReplays.map((r) => r.id)).toEqual(['side'])
})

it('matches the fallback for pins, damage ties, teams outside the top five and benchmark counts', () => {
  const replays = Array.from({ length: 150 }, (_, i) => ({
    ...replay(String(i)),
    damage: i === 149 ? null : i < 2 ? 500 : 100,
    units: i === 148 ? ['Example'] : null,
    created_at: i === 1 ? '2026-10-01T00:00:00Z' : null
  }))
  const args = {
    lineup,
    playbooks,
    replays,
    mapImageUrlsByBoardId: {},
    guildPinnedReplayIdsByKey: { 'magnus|boss': '149' },
    metaAtlasTeamsBySlot: {
      magnus__M1__0: {
        teamHash: null,
        teamComposition: null,
        metaTeam: null,
        raritySet: 'M1',
        units: [],
        damageP90: 100,
        damageP75: null,
        damageAvg: null,
        attackCount: null,
        season: null
      }
    }
  }
  const expected = buildSeasonalBossHubData(args)
  const card = expected.groups[0].cards[0]
  expect(card.topTeamUnits).toEqual(['Example'])
  expect(card.mainEncounter.metaAtlasBenchmarkRank).toBe(3)
  expect(card.topReplays.map((r) => r.id)).toEqual(['149', '1', '0', '2', '3'])
  let calls = 0
  let packed: number[] = []
  const replayBatch = (input: Float64Array, benchmark: number) => {
    calls++
    packed = [
      input.length,
      input[6],
      input[4 * 148 + 3],
      ...input.slice(-4),
      benchmark
    ]
    return Uint32Array.of(149, 1, 0, 2, 3, 148, 1, 2)
  }
  expect(buildSeasonalBossHubData({ ...args, replayBatch })).toEqual(expected)
  expect(packed).toEqual([
    600,
    Date.parse('2026-10-01T00:00:00Z'),
    1,
    10100000000,
    NaN,
    0,
    0,
    100
  ])
  buildSeasonalBossHubData({
    ...args,
    replays: replays.slice(0, 1),
    replayBatch
  })
  expect(calls).toBe(1)
  for (const broken of [
    () => Uint32Array.of(0),
    () => Uint32Array.of(0, 1, 2, 3, 4, 0, 150, 0),
    () => Uint32Array.of(0, 1, 2, 3, 4, 0, 1, 151),
    () => Uint32Array.of(0, 1, 2, 3, 4, 150, 0, 0),
    () => {
      throw new Error('trap')
    }
  ]) {
    expect(buildSeasonalBossHubData({ ...args, replayBatch: broken })).toEqual(
      expected
    )
  }
})

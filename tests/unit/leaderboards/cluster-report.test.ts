import { describe, expect, it, vi } from 'vitest'
import type { TypedSupabaseClient } from '@tacticus/app-core/types'
import {
  buildLeaderAnalyticsModel,
  type LeaderBattleRow
} from '@/app/(dashboard)/leaderboards/components/leader-analytics-model'
import { readSeasonHits } from '@/app/(dashboard)/leaderboards/components/cluster-report-data'
import { bossStandings } from '@/app/(dashboard)/leaderboards/components/boss-standings'
import {
  buildClusterBossMatrices,
  type ClusterBossMatrixRow
} from '@/app/lib/data/cluster-boss-matrix'

function battle(id: number, who: string, lap: number | null, amount = 100) {
  return {
    id,
    Guild: 'Example',
    Season: '112',
    displayName: 'Same',
    userId: who,
    damageDealt: amount,
    damageType: 'Battle',
    Name: 'Magnus',
    tier: 5,
    set: 0,
    timestamp: '2026-07-03T11:00:00Z',
    completedOn: '2026-07-03T11:00:00Z',
    rarity: 'Legendary',
    loopIndex: lap,
    remainingHp: 36
  } satisfies LeaderBattleRow & { id: number }
}
const summary = (battles: LeaderBattleRow[]) =>
  buildLeaderAnalyticsModel({
    battles,
    guildConfigs: [],
    playerMappings: [],
    apiCoverage: [],
    veteranCountByGuild: new Map(),
    now: Date.parse('2026-07-03T12:00:00Z')
  }).metrics[0]!
describe('season metrics', () => {
  it('distinguishes same-name players and follows a renamed player by ID', () => {
    const guild = summary([
      battle(0, 'example-a', 0, 150),
      battle(1, 'example-b', 1, 350)
    ])
    expect(guild.totalPlayers).toBe(2)
    expect(guild.avgDamagePerPlayer).toBe(250)
    expect(
      summary([
        battle(0, 'example-a', 1),
        { ...battle(1, 'example-a', 1), displayName: 'Changed' }
      ]).totalPlayers
    ).toBe(1)
  })
  it('keeps loop zero distinct and uses the whole season to number laps', () => {
    const guild = summary([battle(0, 'a', 0), battle(1, 'b', 1)])
    expect(guild.tokensPerLoop).toEqual({ 0: 1, 1: 1 })
    expect(guild.finalLoop).toBe(2)
    expect(
      summary([battle(0, 'a', 0), battle(1, 'b', 2), battle(2, 'c', 4)])
        .finalLoop
    ).toBe(3)
    expect(summary([battle(1, 'a', null)]).finalLoop).toBeNull()
    expect(summary([battle(1, 'a', 1), battle(2, 'a', 2)]).finalLoop).toBe(2)
  })
  it('retains last activity without the optional coverage report', () => {
    const guild = summary([battle(0, 'a', 0)])
    expect(guild.lastDataUpdate).toBe('2026-07-03T11:00:00Z')
    expect(guild.dataFreshness).toBe('current')
    expect(guild.playersWithApiKey).toBeUndefined()
  })
})
function client(repeat = false) {
  const hits = [battle(3, 'a', 0), battle(2, 'b', 0), battle(1, 'c', 1)]
  const builder = {
    select: vi.fn(() => builder),
    eq: vi.fn(() => builder),
    order: vi.fn(() => builder),
    abortSignal: vi.fn(() => builder),
    range: vi.fn((from: number) =>
      Promise.resolve({
        data: hits.slice(repeat ? 0 : from, (repeat ? 0 : from) + 1),
        count: hits.length,
        error: null
      })
    )
  }
  return {
    db: { from: () => builder } as unknown as TypedSupabaseClient,
    builder
  }
}
describe('complete scoped results', () => {
  it('assembles pages below the requested limit with the requested season and cluster on every page', async () => {
    const { db, builder } = client()
    const data = await readSeasonHits(
      db,
      { accessLevel: 'cluster', guildCode: 'Example', clusterCode: 'Group' },
      '112'
    )
    expect(data.map((row) => row.id)).toEqual([3, 2, 1])
    expect(builder.eq.mock.calls).toEqual(
      Array(3)
        .fill([
          ['Season', '112'],
          ['cluster_code', 'Group']
        ])
        .flat()
    )
    expect(builder.order).toHaveBeenCalledWith('id', { ascending: false })
    expect(builder.range).toHaveBeenCalledTimes(3)
  })
  it('keeps guild filters and rejects overlap rather than counting one hit twice', async () => {
    const { db, builder } = client(true)
    await expect(
      readSeasonHits(
        db,
        { accessLevel: 'guild', guildCode: 'Example', clusterCode: null },
        '112'
      )
    ).rejects.toThrow()
    expect(builder.eq).toHaveBeenCalledWith('Guild', 'Example')
  })
  it('never sends a report query before the membership context resolves', async () => {
    const { db, builder } = client()
    await expect(
      readSeasonHits(
        db,
        { accessLevel: 'cluster', clusterCode: null, guildCode: 'Example' },
        '112'
      )
    ).rejects.toThrow()
    expect(builder.select).not.toHaveBeenCalled()
  })
})
const stage = (
  guild_code: string,
  params: Partial<ClusterBossMatrixRow> = {}
): ClusterBossMatrixRow => ({
  guild_code,
  rarity: 'Legendary',
  set: 0,
  boss_name: 'Magnus',
  encounter_id: 0,
  loop_index: 0,
  tokens: 6,
  total_damage: 620,
  finisher_tokens: 1,
  finisher_damage: 20,
  killed: true,
  ...params
})
const matrix = buildClusterBossMatrices(
  [
    stage('Example A'),
    stage('Example B'),
    stage('Example C', {
      tokens: 1,
      total_damage: 40,
      finisher_tokens: 0,
      finisher_damage: 0,
      killed: false
    }),
    stage('Example D', {
      tokens: 0,
      total_damage: 0,
      finisher_tokens: 0,
      finisher_damage: 0
    }),
    stage('Example E', { set: 1 })
  ],
  { loopIndex: 0, includeFinishers: false, includeSideBosses: true }
)
describe('boss comparisons', () => {
  it('preserves ties and does not let an unfinished kill win a token comparison', () => {
    const ranking = bossStandings(matrix, 'L1', 'tokens')
    expect(ranking.map((row) => [row.guild, row.value, row.rank])).toEqual([
      ['Example D', 0, 1],
      ['Example A', 6, 2],
      ['Example B', 6, 2],
      ['Example C', 1, null],
      ['Example E', null, null]
    ])
    expect(ranking[3]!.live).toBe(true)
  })
  it('uses full-precision averages and leaves missing attempts unranked', () => {
    const ranking = bossStandings(matrix, 'L1', 'damage')
    expect(ranking.map((row) => row.rank)).toEqual([1, 1, 3, null, null])
    expect(ranking.map((row) => row.value)).toEqual([120, 120, 40, null, null])
  })
})

import { readStageHits } from '@/app/components/boss-performance/read-stage-hits'
import { describe, expect, it, vi } from 'vitest'
import { readBossStages } from '@/app/components/BossLevelSelector'

const { from } = vi.hoisted(() => ({ from: vi.fn() }))
vi.mock('@/app/lib/db/client', () => ({ dbClient: () => ({ from }) }))

const scope = {
  selectedSeason: '112',
  selectedGuild: 'EXAMPLE',
  clusterCode: 'EXAMPLE-GROUP',
  guildLabel: 'Example Vanguard'
}
const main = {
  id: 1,
  type: 'Magnus',
  Name: 'Magnus the Red',
  rarity: 'Legendary',
  set: 1,
  loopIndex: 0,
  encounterId: 0
}
function client() {
  const range = vi.fn()
  const query = {
    select: vi.fn().mockReturnThis(),
    eq: vi.fn().mockReturnThis(),
    order: vi.fn().mockReturnThis(),
    range
  }
  from.mockReturnValue(query)
  return query
}

describe('boss stage catalogue read', () => {
  it('keeps the guild, season and cluster on every page even when the server caps the response', async () => {
    const query = client()
    query.range
      .mockResolvedValueOnce({ data: [main], error: null, count: 2 })
      .mockResolvedValueOnce({
        data: [{ ...main, id: 2, encounterId: 1, Name: 'Example Prime' }],
        error: null,
        count: 2
      })
    const stages = await readBossStages(scope)
    expect(from).toHaveBeenCalledWith('EOT_GR_data')
    expect(query.eq.mock.calls).toEqual(
      Array(2)
        .fill([
          ['Guild', 'EXAMPLE'],
          ['Season', '112'],
          ['damageType', 'Battle'],
          ['cluster_code', 'EXAMPLE-GROUP']
        ])
        .flat()
    )
    expect(query.select).toHaveBeenCalledWith(
      expect.stringContaining('encounterId'),
      { count: 'exact' }
    )
    expect(query.order).toHaveBeenCalledWith('id')
    expect(query.range.mock.calls).toEqual([
      [0, 999],
      [1, 1000]
    ])
    expect(stages).toMatchObject([
      {
        code: 'L2',
        main: 1,
        primes: 1,
        name: 'Magnus the Red',
        primeAliases: ['exampleprime']
      }
    ])
  })
  it('supports a standalone guild without broadening the guild filter', async () => {
    const query = client()
    query.range.mockResolvedValueOnce({ data: [], count: 0, error: null })
    await expect(
      readBossStages({ ...scope, clusterCode: null })
    ).resolves.toEqual([])
    expect(query.eq.mock.calls).toEqual([
      ['Guild', 'EXAMPLE'],
      ['Season', '112'],
      ['damageType', 'Battle']
    ])
  })
  it('raises a failed page or incomplete snapshot instead of publishing sample stages', async () => {
    const query = client()
    query.range
      .mockResolvedValueOnce({ data: [main], count: 2, error: null })
      .mockResolvedValueOnce({
        data: null,
        count: null,
        error: new Error('Interrupted')
      })
    await expect(readBossStages(scope)).rejects.toThrow('Interrupted')
    query.range.mockResolvedValueOnce({ data: [], count: 1, error: null })
    await expect(readBossStages(scope)).rejects.toThrow('incomplete')
  })
})

describe('lap detail scope', () => {
  it('loads every attempt for the chosen stage across name variants, with identical filters after a server cap', async () => {
    const query = client()
    query.range
      .mockResolvedValueOnce({ data: [main], error: null, count: 2 })
      .mockResolvedValueOnce({
        data: [{ ...main, id: 2, Name: 'Example Variant' }],
        error: null,
        count: 2
      })
    const hits = await readStageHits({ ...scope, rarity: 'Epic', set: 1 })
    expect(hits.map((row) => row.Name)).toEqual([main.Name, 'Example Variant'])
    expect(query.eq.mock.calls).toEqual(
      Array(2)
        .fill([
          ['Guild', 'EXAMPLE'],
          ['Season', '112'],
          ['rarity', 'Epic'],
          ['set', 1],
          ['damageType', 'Battle'],
          ['cluster_code', 'EXAMPLE-GROUP']
        ])
        .flat()
    )
    expect(query.order).toHaveBeenCalledWith('id')
    expect(query.select).toHaveBeenCalledWith(
      expect.stringContaining('remainingHp'),
      { count: 'exact' }
    )
  })
})

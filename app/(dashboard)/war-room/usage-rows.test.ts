import { describe, expect, it } from 'vitest'
import { HeroCatalog } from '@/app/lib/catalogs/heroes'
import { buildUsageRows, visibleUsage } from './usage-rows'
import type { HeroUsage } from './types'
const catalog = new HeroCatalog([
  {
    unitId: 'unit-a',
    displayName: 'Test hero',
    category: 'hero',
    engineId: 'engine-a',
    faction: 'Example',
    traits: [],
    iconUrl: ''
  },
  {
    unitId: 'unit-b',
    displayName: 'Test machine',
    category: 'mow',
    faction: 'Example',
    traits: [],
    iconUrl: ''
  }
])
const example: HeroUsage = {
  unit_id: 'unit-a',
  war_id: 'test',
  player_id: 'member-a',
  player_name: 'Same name',
  times_fielded: 2,
  times_died: 0,
  is_mow: false
}
describe('Active war usage', () => {
  it('joins native and catalog ids, preserving equal names and explicit zeros', () => {
    const rows = buildUsageRows(
      [
        example,
        { ...example, unit_id: 'engine-a' },
        { ...example, player_id: 'member-b', times_died: 2 },
        { ...example, unit_id: ' ' }
      ],
      catalog
    )
    expect(rows).toHaveLength(1)
    expect(rows[0]).toMatchObject({
      name: 'Test hero',
      usedBy: 2,
      timesFielded: 6,
      timesDied: 2,
      players: [
        { name: 'Same name', fielded: 4, losses: 0 },
        { name: 'Same name', fielded: 2, losses: 2 }
      ]
    })
  })
  it('filters machines and heroes by name or identifier', () => {
    const rows = buildUsageRows(
      [example, { ...example, unit_id: 'unit-b' }],
      catalog
    )
    expect(visibleUsage(rows, 'machines', ' MAcH ')).toMatchObject([
      { name: 'Test machine' }
    ])
    expect(visibleUsage(rows, 'heroes', 'UNIT-')).toMatchObject([
      { name: 'Test hero' }
    ])
    expect(visibleUsage(rows, 'all', 'absent')).toEqual([])
  })
})

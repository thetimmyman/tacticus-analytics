import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '@tacticus/app-core/types'
import { describe, expect, it, vi } from 'vitest'
import { loadFights } from '@/app/lib/meta/fight-evidence'
import { atlasRow } from './atlas-rows'

const client = (pages: unknown[][], error: unknown = null) => {
  const range = vi.fn(async () => ({ data: pages.shift() ?? [], error }))
  const query: Record<string, unknown> = { range }
  for (const step of ['select', 'or', 'not', 'order'])
    query[step] = vi.fn(() => query)
  return {
    range,
    supabase: { from: () => query } as unknown as SupabaseClient<Database>
  }
}
const row = (team_hash: string, typical_damage: number) =>
  atlasRow({
    team_hash,
    typical_damage,
    season: '1',
    boss_type: 'Boss',
    encounter_index: 0
  })

describe('loadFights', () => {
  it('reads every page before ranking, so a late winner still wins', async () => {
    const full = Array.from({ length: 10_000 }, () => row('first', 1000))
    const { supabase, range } = client([full, [row('late', 2000)]])
    const fights = await loadFights(supabase, '1', ['Boss'])
    expect(range.mock.calls).toEqual([
      [0, 9_999],
      [10_000, 19_999]
    ])
    expect(fights.get('Boss|L1|0')?.lineups[0]?.team_hash).toBe('late')
  })

  it('fails when a page fails instead of ranking what it has', async () => {
    const { supabase } = client([[]], new Error('down'))
    await expect(loadFights(supabase, '1', ['Boss'])).rejects.toThrow('down')
  })
})

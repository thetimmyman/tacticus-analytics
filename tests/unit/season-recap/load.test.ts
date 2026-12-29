import { expect, it, vi } from 'vitest'
import { fetchRaid } from '@/app/components/season-recap/load-raid'
import type { TypedSupabaseClient } from '@tacticus/app-core/types'

function client(pages: { count: number; data: unknown[] }[]) {
  const range = vi.fn(async (_from: number, _to: number) => pages.shift())
  const order = vi.fn().mockReturnThis()
  const rpc = vi.fn().mockResolvedValue({
    data: [{ user_id: 'm1', avg_vs_guild: null, total_battles: 1 }]
  })
  const chain = {
    select: vi.fn().mockReturnThis(),
    eq: vi.fn().mockReturnThis(),
    in: vi.fn().mockReturnThis(),
    order,
    range
  }
  const db = { from: () => chain, rpc } as unknown as TypedSupabaseClient
  return { db, chain, range, rpc }
}
const battle = {
  userId: 'm1',
  displayName: 'Topaz',
  damageDealt: 50,
  damageType: 'Battle',
  encounterId: 0
}
it('fetches the entire visible season, scoped by guild, under server row caps', async () => {
  const { db, chain, range, rpc } = client([
    { count: 2, data: [{ id: 2, ...battle }] },
    { count: 2, data: [{ id: 1, ...battle }] }
  ])
  const raid = await fetchRaid(db, 'Starforge', '42', [])
  expect(raid.tokens).toBe(2)
  expect(raid.players[0]?.relative).toBeNull()
  expect(chain.eq).toHaveBeenCalledWith('Guild', 'Starforge')
  expect(chain.eq).toHaveBeenCalledWith('Season', '42')
  expect(chain.order).toHaveBeenCalledWith('id', { ascending: false })
  expect(range.mock.calls[1]?.[0]).toBe(1)
  expect(rpc).toHaveBeenCalledWith(
    'get_player_performance_summary',
    expect.objectContaining({ p_guild_code: 'Starforge', p_season: '42' })
  )
})
it('never publishes a truncated or shifting season', async () => {
  const first = { count: 2, data: [{ id: 2, ...battle }] }
  for (const last of [
    { count: 2, data: [] },
    first,
    { count: 3, data: [{ id: 1, ...battle }] }
  ]) {
    const { db } = client([first, last])
    await expect(fetchRaid(db, 'Starforge', '42', [])).rejects.toThrow()
  }
})

it('keeps the complete report when optional server initialization fails', async () => {
  const data = Array.from({ length: 512 }, (_, id) => ({
    ...battle,
    id,
    rarity: 'Mythic',
    set: 0
  }))
  const { db } = client([{ count: data.length, data }])
  const warm = vi.fn().mockRejectedValue(new Error('unavailable'))
  const report = await fetchRaid(db, 'Starforge', '42', [], undefined, warm)
  expect(warm).toHaveBeenCalledOnce()
  expect(report.bosses[0]?.season.avg).toBe(50)
})

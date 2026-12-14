import { beforeEach, expect, it, vi } from 'vitest'
import {
  listTeams,
  saveTeam,
  removeTeam
} from '@/app/(dashboard)/wars/_components/lineup-storage'
import type { WarLineup } from '@/app/(dashboard)/wars/_hooks/useWarLineups'
const { table } = vi.hoisted(() => ({
  table: {
    select: vi.fn().mockReturnThis(),
    eq: vi.fn().mockReturnThis(),
    is: vi.fn().mockReturnThis(),
    order: vi.fn(),
    insert: vi.fn().mockReturnThis(),
    update: vi.fn().mockReturnThis(),
    delete: vi.fn().mockReturnThis(),
    maybeSingle: vi.fn()
  }
}))
vi.mock('@/app/lib/db/client', () => ({
  dbClient: () => ({ from: () => table })
}))
const owner = { guildCode: 'EXAMPLE', userId: 'example-member' }
const values = {
  lineup_name: 'Example team',
  heroes: ['unit-a'],
  machine_of_war: null,
  notes: null
}
const row: WarLineup = {
  ...values,
  id: 'example-row',
  guild_code: owner.guildCode,
  user_id: owner.userId,
  lineup_type: 'defensive',
  slot_number: 1,
  created_at: null,
  updated_at: '2026-08-01T00:00:00Z'
}
beforeEach(() => {
  vi.clearAllMocks()
})
it('reads personal slots once and handles null hero lists', async () => {
  table.order.mockResolvedValue({
    data: [{ ...row, heroes: null }],
    error: null
  })
  expect(await listTeams(owner)).toEqual([{ ...row, heroes: [] }])
  expect(table.eq).toHaveBeenCalledWith('guild_code', owner.guildCode)
  expect(table.eq).toHaveBeenCalledWith('user_id', owner.userId)
})
it('inserts a new slot without replacing a team created in another tab', async () => {
  table.maybeSingle.mockResolvedValue({ data: null, error: { code: '23505' } })
  await expect(saveTeam(owner, 'defensive', 1, values)).rejects.toThrow(
    /changed/
  )
  expect(table.insert).toHaveBeenCalledWith(
    expect.objectContaining({
      ...values,
      user_id: owner.userId,
      guild_code: owner.guildCode,
      slot_number: 1,
      lineup_type: 'defensive'
    })
  )
  expect(table.update).not.toHaveBeenCalled()
})
it('checks the occupied slot version before editing', async () => {
  table.maybeSingle.mockResolvedValue({ data: row, error: null })
  const saved = await saveTeam(owner, 'defensive', 1, values, row)
  expect(table.update).toHaveBeenCalledOnce()
  expect(table.eq).toHaveBeenCalledWith('updated_at', row.updated_at)
  expect(saved.id).toBe(row.id)
})
it('never treats an unconfirmed removal as success', async () => {
  table.maybeSingle.mockResolvedValue({ data: null, error: null })
  await expect(removeTeam(owner, { ...row, updated_at: null })).rejects.toThrow(
    /changed/
  )
  expect(table.is).toHaveBeenCalledWith('updated_at', null)
  expect(table.eq).toHaveBeenCalledWith('id', row.id)
  expect(table.eq).toHaveBeenCalledWith('user_id', owner.userId)
})
it('rejects invalid writes before submitting', async () => {
  await expect(saveTeam(owner, 'defensive', 6, values)).rejects.toThrow()
  await expect(
    saveTeam(owner, 'defensive', 1, { ...values, heroes: ['a', 'a'] })
  ).rejects.toThrow()
  await expect(saveTeam(owner, 'offensive', 1, values, row)).rejects.toThrow()
  expect(table.insert).not.toHaveBeenCalled()
  expect(table.update).not.toHaveBeenCalled()
})

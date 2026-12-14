import { beforeEach, it, vi, expect } from 'vitest'
import { savePlan } from '@/app/(dashboard)/wars/_components/zone-storage'
const { read, write } = vi.hoisted(() => ({ read: vi.fn(), write: vi.fn() }))
vi.mock('@/app/lib/db/client', () => ({
  dbClient: () => ({
    from: () => ({
      select: () => ({ eq: read }),
      upsert: (rows: unknown, opts: unknown) => ({
        select: () => write(rows, opts)
      })
    })
  })
}))
const changes = [{ zoneId: 'Trenches1', before: ['Example One'], after: [] }]
beforeEach(() => {
  read.mockReset()
  write.mockReset()
})
it('persists explicit empty slots and verifies the saved rows', async () => {
  read.mockResolvedValue({
    data: [{ zone_id: 'Trenches1', assigned_players: ['Example One'] }]
  })
  write.mockResolvedValue({
    data: [{ zone_id: 'Trenches1', assigned_players: [] }]
  })
  const result = await savePlan('EXAMPLE', changes)
  expect(result?.get('Trenches1')).toEqual([])
  expect(read).toHaveBeenCalledWith('guild_code', 'EXAMPLE')
  expect(write).toHaveBeenCalledExactlyOnceWith(
    [
      {
        guild_code: 'EXAMPLE',
        zone_id: 'Trenches1',
        assigned_players: [],
        updated_at: expect.any(String)
      }
    ],
    { onConflict: 'guild_code,zone_id' }
  )
})
it('does not overwrite a more recent edit to a changed zone', async () => {
  read.mockResolvedValue({
    data: [{ zone_id: 'Trenches1', assigned_players: ['Example Two'] }]
  })
  expect(await savePlan('EXAMPLE', changes)).toBeNull()
  expect(write).not.toHaveBeenCalled()
})
it('stops when the current plan or the saved assignments cannot be verified', async () => {
  read.mockResolvedValueOnce({ data: null, error: new Error('Unable to read') })
  await expect(savePlan('EXAMPLE', changes)).rejects.toThrow()
  expect(write).not.toHaveBeenCalled()
  read.mockResolvedValue({
    data: [{ zone_id: 'Trenches1', assigned_players: ['Example One'] }]
  })
  write.mockResolvedValueOnce({ data: [] }).mockResolvedValueOnce({
    data: [{ zone_id: 'Trenches1', assigned_players: ['Example One'] }]
  })
  await expect(savePlan('EXAMPLE', changes)).rejects.toThrow()
  await expect(savePlan('EXAMPLE', changes)).rejects.toThrow()
})

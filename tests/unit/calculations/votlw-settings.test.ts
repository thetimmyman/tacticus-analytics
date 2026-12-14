import { beforeEach, describe, expect, it, vi } from 'vitest'
import { updateVOTLWSettingsAction as save } from '@/app/components/votlw/actions'
const { db, role, clear, revalidate } = vi.hoisted(() => ({
  db: vi.fn(),
  role: vi.fn(),
  clear: vi.fn(),
  revalidate: vi.fn()
}))
vi.mock('@/app/lib/auth', () => ({ requireRole: role }))
vi.mock('@/app/lib/db', () => ({ db }))
vi.mock('next/cache', () => ({ revalidatePath: revalidate }))
vi.mock('@/app/lib/calculations/guild-settings', () => ({
  clearGuildSettingsCache: clear
}))

const record = {
  applyTokenOffenderFiltering: false,
  tokenOffenderThreshold: 4,
  tokenAbuserThreshold: 15
}
const input = {
  ...record,
  guildCode: 'EXAMPLE',
  applyTokenOffenderFiltering: true,
  expected: record
}
const query = {
  from: vi.fn().mockReturnThis(),
  update: vi.fn().mockReturnThis(),
  eq: vi.fn().mockReturnThis(),
  is: vi.fn().mockReturnThis(),
  select: vi.fn().mockReturnThis(),
  maybeSingle: vi.fn()
}
beforeEach(() => {
  vi.clearAllMocks()
  role.mockResolvedValue({ profile: { guild_code: 'EXAMPLE' } })
  db.mockResolvedValue(query)
  query.maybeSingle.mockResolvedValue({
    data: { guild_code: 'EXAMPLE' },
    error: null
  })
})
describe('Award setting changes', () => {
  it('keeps a higher existing guild cutoff intact when switching the filter', async () => {
    expect(await save(input)).toEqual({ success: true })
    expect(role).toHaveBeenCalledWith('officer')
    expect(query.update).toHaveBeenCalledWith(
      expect.objectContaining({
        apply_token_offender_filtering: true,
        token_abuser_threshold: 15
      })
    )
    expect(query.eq.mock.calls).toEqual(
      expect.arrayContaining([
        ['guild_code', 'EXAMPLE'],
        ['apply_token_offender_filtering', false],
        ['token_offender_threshold', 4],
        ['token_abuser_threshold', 15]
      ])
    )
    expect(clear).toHaveBeenCalledWith('EXAMPLE')
    expect(revalidate).toHaveBeenCalledWith('/votlw')
  })
  it('checks unset cutoffs as null before substituting the defaults', async () => {
    const expected = {
      ...record,
      tokenOffenderThreshold: null,
      tokenAbuserThreshold: null
    }
    expect(
      (await save({ ...input, expected, tokenAbuserThreshold: 5 })).success
    ).toBe(true)
    expect(query.is.mock.calls).toEqual([
      ['token_offender_threshold', null],
      ['token_abuser_threshold', null]
    ])
  })
  it('reports a stale or unconfirmed save without clearing caches', async () => {
    query.maybeSingle.mockResolvedValueOnce({ data: null, error: null })
    expect(await save(input)).toMatchObject({ success: false, conflict: true })
    expect(clear).not.toHaveBeenCalled()
    expect(revalidate).not.toHaveBeenCalled()
  })
  it.each([0, 2.7, 15, NaN, Infinity])(
    'rejects a new cutoff of %s instead of silently changing it',
    async (tokenOffenderThreshold) => {
      expect((await save({ ...input, tokenOffenderThreshold })).success).toBe(
        false
      )
      expect(query.update).not.toHaveBeenCalled()
    }
  )
  it('keeps settings scoped to the signed-in officer’s guild', async () => {
    expect((await save({ ...input, guildCode: 'OTHER' })).success).toBe(false)
    expect(query.update).not.toHaveBeenCalled()
  })
})

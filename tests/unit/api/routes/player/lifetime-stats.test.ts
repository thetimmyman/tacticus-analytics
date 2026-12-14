import { beforeEach, describe, expect, it, vi } from 'vitest'
const fx = vi.hoisted(() => ({ from: vi.fn(), user: vi.fn() }))
vi.mock('@/app/lib/db', () => ({ db: async () => ({ from: fx.from }) }))
vi.mock('@/app/lib/api/session-user', () => ({ requireSessionUser: fx.user }))
vi.mock('@/app/lib/middleware/errorHandler', () => ({
  withErrorHandler: <Handler>(handler: Handler) => handler
}))
import { GET } from '@/app/api/player/lifetime-stats/route'

const player = 'example-player'
function pageOf<T>(rows: T[], cap = 3) {
  const page = {
    select: vi.fn(() => page),
    eq: vi.fn(() => page),
    order: vi.fn(() => page),
    range: vi.fn(async (from: number, to: number) => ({
      data: rows.slice(from, Math.min(to + 1, from + cap)),
      count: rows.length,
      error: null as unknown
    }))
  }
  return page
}
const raider = (id: number) => ({
  id,
  Season: id < 4 ? '8' : id === 4 ? null : '9',
  remainingHp: id === 3 ? 0 : null,
  damageDealt: id === 2 ? null : id * 2,
  Name: 'Example boss ' + id
})
function setup() {
  const profile = {
    select: vi.fn(() => profile),
    eq: vi.fn(() => profile),
    maybeSingle: vi
      .fn()
      .mockResolvedValue({ data: { player_id: player }, error: null })
  }
  const raids = pageOf(Array.from({ length: 7 }, (_, i) => raider(i + 1)))
  const wars = pageOf(
    Array.from({ length: 10001 }, (_, i) => ({
      id: 'attempt-' + i,
      war_id: i === 10000 ? 'last' : 'earlier'
    })),
    1000
  )
  fx.from.mockImplementation((table: string) => {
    if (table === 'current_user_player_mapping') return profile
    if (table === 'EOT_GR_data') return raids
    if (table === 'guild_war_player_attempts') return wars
    throw new Error('Unexpected query')
  })
  return { profile, raids, wars }
}
describe('personal activity totals', () => {
  beforeEach(() => {
    vi.resetAllMocks()
    fx.user.mockResolvedValue({ id: 'example-member' })
  })
  it('counts each season and war once, even beyond the page size, and keeps the best hit', async () => {
    const { profile, raids, wars } = setup()
    const response = await GET()
    expect(await response.json()).toEqual({
      seasonsParticipated: 2,
      lordsFelled: 1,
      bestDamage: { damage: 14, bossName: 'Example boss 7' },
      submissionCount: 7,
      guildWarsParticipated: 2
    })
    expect(profile.eq).toHaveBeenCalledWith('user_id', 'example-member')
    expect(profile.eq).toHaveBeenCalledWith('is_current', true)
    expect(raids.eq).toHaveBeenCalledWith('userId', player)
    expect(wars.eq).toHaveBeenCalledWith('player_id', player)
    expect(raids.order).toHaveBeenCalledWith('id')
    expect(wars.order).toHaveBeenCalledWith('id')
    expect(wars.range).toHaveBeenCalledTimes(11)
    expect(raids.range).toHaveBeenCalledTimes(3)
  })
  it('includes measured zero damage without inventing a season for a missing value', async () => {
    const { raids, wars } = setup()
    raids.range.mockResolvedValueOnce({
      data: [{ ...raider(4), damageDealt: 0 }],
      error: null,
      count: 1
    })
    wars.range.mockResolvedValueOnce({ data: [], error: null, count: 0 })
    const result = await GET()
    expect(await result.json()).toMatchObject({
      seasonsParticipated: 0,
      bestDamage: { damage: 0 },
      submissionCount: 1,
      guildWarsParticipated: 0
    })
  })
  it.each(['profile', 'raids', 'wars'])(
    'rejects a failed %s read instead of reporting zero',
    async (source) => {
      const { profile, raids, wars } = setup()
      const failure = { data: null, error: { message: 'example error' } }
      if (source === 'profile') profile.maybeSingle.mockResolvedValue(failure)
      else if (source === 'raids')
        raids.range.mockResolvedValueOnce({
          data: [],
          count: 0,
          error: failure.error
        })
      else
        wars.range.mockResolvedValueOnce({
          data: [],
          count: 0,
          error: failure.error
        })
      await expect(GET()).rejects.toThrow(/unavailable/i)
    }
  )
  it('leaves a missing membership distinct from an empty history', async () => {
    const { profile, raids } = setup()
    profile.maybeSingle.mockResolvedValue({ data: null, error: null })
    expect(await (await GET()).json()).toMatchObject({ linked: false })
    expect(raids.range).not.toHaveBeenCalled()
  })
})

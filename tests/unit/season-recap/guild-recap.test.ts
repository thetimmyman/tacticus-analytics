import { expect, it, vi } from 'vitest'
import { raidReport, type RaidHit } from '@/app/components/season-recap/raid'

const mocks = vi.hoisted(() => ({ raid: vi.fn() }))
vi.mock('server-only', () => ({}))
vi.mock('@/app/components/votlw/load-awards', () => ({
  loadVOTLWData: async () => ({
    guildLabel: 'Ferrum Wardens',
    playerPoints: [
      { displayName: 'Opal', totalPoints: 9 },
      { displayName: 'Quill', totalPoints: 4 }
    ],
    setWinners: [],
    seasonAwards: null,
    missingUsage: false
  })
}))
vi.mock('@/app/components/season-recap/load-raid', () => ({
  fetchRaid: mocks.raid
}))
vi.mock('@/app/components/season-recap/load-style', async () => {
  const { guildStyle } = await import('@/app/components/season-recap/identity')
  return { loadStyle: async (_: unknown, code: string) => guildStyle(code) }
})
vi.mock('@/app/lib/member-labels-server', () => ({
  getMemberLabelMap: async () => new Map()
}))

import { guildRecap } from '@/app/lib/season-recap/recap'

/** Nine cleared passes, one more than a loop picture holds. */
const hits = Array.from({ length: 9 }, (_, loopIndex) =>
  ['Opal', 'Quill'].map((displayName, i): RaidHit => {
    const day = `2026-01-${String(loopIndex + 1).padStart(2, '0')}`
    return {
      userId: displayName,
      displayName,
      damageType: 'Battle',
      damageDealt: 900_000 - 200_000 * i,
      rarity: 'Legendary',
      set: 3,
      encounterId: 0,
      Name: 'Tervigon',
      loopIndex,
      remainingHp: i ? 0 : 700_000,
      maxHp: 1_600_000,
      startedOn: `${day}T00:0${i}:00Z`,
      completedOn: `${day}T00:0${i + 1}:00Z`,
      heroDetails: null
    }
  })
).flat()

it('posts every season picture that Share recap offers', async () => {
  mocks.raid.mockResolvedValue(raidReport(hits, ['L4']))
  const db = {} as Parameters<typeof guildRecap>[0]

  const recap = await guildRecap(db, 'sample', 42)

  expect(recap!.files.map(({ name }) => name)).toEqual([
    'awards.png',
    'bosses.png',
    'loops-1.png',
    'loops-2.png',
    'standings-1.png'
  ])
  for (const { data } of recap!.files) expect(data.type).toBe('image/png')
  const loops = recap!.payload.embeds!.filter(({ title }) =>
    title?.startsWith('Tokens by loop')
  )
  expect(loops.map(({ title }) => title)).toEqual([
    'Tokens by loop (1 of 2)',
    'Tokens by loop (2 of 2)'
  ])
  expect(loops[0]!.description).toContain('loop by loop')
  expect(loops[1]!.description).toBeUndefined()
})

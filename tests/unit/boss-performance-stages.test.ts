import { describe, expect, it } from 'vitest'
import {
  stageCatalogue,
  stageSelection,
  stageQuery,
  type StageHit
} from '@/app/components/boss-performance/stages'

const hit = (
  rarity: string,
  set: number,
  type: string,
  loopIndex = 0
): StageHit => ({ type, rarity, set, loopIndex, Name: type, encounterId: 0 })
const stages = stageCatalogue([
  hit('Legendary', 0, 'Magnus'),
  hit('Legendary', 1, 'Mortarion'),
  hit('Legendary', 2, 'BelisariusRW', 1),
  hit('Legendary', 2, 'BelisariusRW', 3),
  {
    ...hit('Legendary', 2, 'BelisariusRW'),
    encounterId: 1,
    Name: 'Example Prime'
  },
  hit('Mythic', 0, 'Mortarion'),
  hit('Epic', 0, 'TervigonGorgon'),
  hit('Common', 1, 'TervigonKronos'),
  hit('invalid', 1, 'Ignore')
])
const pick = (search = '') => stageSelection(stages, search)
const next = (query: string, change: Parameters<typeof stageQuery>[2]) =>
  stageQuery(query, pick(query), change)
describe('stage selection for boss performance', () => {
  it('keeps first-pass levels reachable in order and counts prime tokens separately', () => {
    const initial = pick()
    expect(initial.levels.map((item) => item.code)).toEqual(['M1', 'L3'])
    expect(initial.active?.code).toBe('M1')
    expect(initial.singlePass).toEqual(['L2', 'L1', 'E1', 'C2'])
    expect(initial.levels[1]).toMatchObject({
      name: 'Belisarius Cawl',
      main: 2,
      primes: 1
    })
    expect(
      pick(next('', { include: true })).levels.map((item) => item.code)
    ).toEqual(['M1', 'L3', 'L2', 'L1', 'E1', 'C2'])
  })
  it('honors a first pass link and supports both rarity parameter names', () => {
    expect(pick('level=l1').active?.name).toBe('Magnus the Red')
    expect(pick('level=L1').include).toBe(true)
    expect(pick('rarities=Epic').active?.code).toBe('E1')
    expect(pick('rarity=legendary').active?.code).toBe('L3')
    expect(pick('level=L3&rarity=Mythic').active?.code).toBe('L3')
  })
  it('resolves linked names and variants, and asks which stage for a repeated boss', () => {
    expect(pick('boss=Belisarius+Cawl').active?.code).toBe('L3')
    expect(pick('boss=BelisariusRW').active?.code).toBe('L3')
    expect(pick('boss=TervigonGorgon').active?.code).toBe('E1')
    expect(pick('boss=Example+Prime')).toMatchObject({
      active: { code: 'L3' },
      report: 'primes'
    })
    const ambiguous = pick('boss=Mortarion')
    expect(ambiguous.active).toBeUndefined()
    expect(ambiguous.matches.map((stage) => stage.code)).toEqual(['M1', 'L2'])
    expect(pick('boss=unknown').active).toBeUndefined()
    expect(pick('level=unknown').active).toBeUndefined()
  })
  it('clears stale boss input, preserves season and unrelated parameters, and makes filter updates consistent', () => {
    const query = next(
      'boss=Mortarion&season=112&guild=EXAMPLE&source=guide&rarities=Legendary',
      { code: 'L2' }
    )
    const params = new URLSearchParams(query)
    expect(params.get('level')).toBe('L2')
    expect(params.has('boss')).toBe(false)
    expect(params.has('rarities')).toBe(false)
    expect(params.get('guild')).toBe('EXAMPLE')
    expect(params.get('season')).toBe('112')
    expect(params.get('source')).toBe('guide')
    expect(pick(query).active?.code).toBe('L2')
    expect(pick(next(query, { include: false })).active?.code).toBe('L3')
    expect(pick(next(query, { rarities: ['Mythic'] })).active?.code).toBe('M1')
  })
  it('keeps the printed lap number on a battle link and drops it when leaving the stage', () => {
    const from = 'season=112&level=L3&report=trends&guild=EXAMPLE'
    const query = next(from, { report: 'battles', lap: 4 })
    expect(new URLSearchParams(query).get('lap')).toBe('4')
    expect(pick(query)).toMatchObject({
      report: 'battles',
      logLap: 4,
      active: { stageLoops: [0, 1, 3] }
    })
    expect(
      pick(next(query, { report: 'battles', lap: null })).logLap
    ).toBeNull()
    expect(pick(next(query, { code: 'M1' })).logLap).toBeNull()
    expect(pick(next(query, { report: 'trends' })).logLap).toBeNull()
    expect(pick(query + '&unrelated=1').logLap).toBe(4)
    expect(pick('report=battles&level=L3&lap=-9').logLap).toBeNull()
    expect(pick('report=battles&level=L3&lap=1.2').logLap).toBeNull()
  })
  it('does not invent a stage for an empty season, or a main hit on a prime-only stage', () => {
    expect(stageSelection([], '').levels).toEqual([])
    const primes = stageCatalogue([
      { ...hit('Legendary', 0, 'Mortarion'), Name: 'Typhus', encounterId: 1 }
    ])
    expect(primes[0]).toMatchObject({ name: 'Mortarion', main: 0, primes: 1 })
    expect(stageSelection(primes, '').active?.code).toBe('L1')
  })
  it('keeps a linked prime through stage disambiguation and browser navigation', () => {
    const from = 'boss=Example+Prime'
    const current = pick(from)
    expect(current.primeName).toBe('Example Prime')
    const query = next(from, { code: 'L3' })
    expect(pick(query)).toMatchObject({
      report: 'primes',
      primeName: 'Example Prime'
    })
    expect(pick(next(query, { prime: '' })).primeName).toBe('')
    expect(pick(next(query, { code: 'M1' })).primeName).toBe('')
    expect(pick(next(query, { report: 'players' })).report).toBe('players')
    expect(pick(next(query, { report: 'players' })).primeName).toBe(
      'Example Prime'
    )
  })
  it('keeps prime lore names out of the main stage resolver and links directly to targets', () => {
    const entries = stageCatalogue([
      {
        ...hit('Epic', 0, 'TervigonGorgon'),
        Name: 'Belisarius Prime',
        encounterId: 2
      }
    ])
    expect(
      stageSelection(entries, 'boss=Belisarius+Cawl').active
    ).toBeUndefined()
    expect(stageSelection(entries, 'boss=Belisarius+Prime')).toMatchObject({
      primeName: 'Belisarius Prime',
      report: 'primes'
    })
    expect(pick('level=L3&report=targets').report).toBe('targets')
  })
})

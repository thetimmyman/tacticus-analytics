import { describe, expect, it } from 'vitest'
import {
  defenceLine,
  moveInLine,
  parseLineBody,
  parsePersonalTeamBody,
  parseTeamId,
  toPersonalTeam,
  type PersonalTeam
} from '@/app/lib/war/personal-teams'

const KNOWN = new Set(['alphaOne', 'bravoTwo', 'charlieThree', 'mowFour'])
const resolve = (id: string) => (KNOWN.has(id) ? id : null)
const ID_A = '00000000-0000-4000-8000-0000000000a1'
const ID_B = '00000000-0000-4000-8000-0000000000b2'

function messageOf(run: () => unknown): string {
  try {
    run()
  } catch (error) {
    return (error as Error).message
  }
  return ''
}

describe('parsePersonalTeamBody', () => {
  const valid = {
    side: 'defense',
    name: '  Wall one ',
    priority: 2,
    notes: ' hold the gate ',
    heroes: [
      { unitId: 'alphaOne', role: 'core' },
      { unitId: 'mowFour', role: 'mow' }
    ]
  }

  it('trims and returns only the known fields on create', () => {
    const parsed = parsePersonalTeamBody(
      { ...valid, user_id: 'someone-else', guild_code: 'OTHER', id: ID_A },
      'create',
      resolve
    )
    expect(parsed).toEqual({
      side: 'defense',
      name: 'Wall one',
      priority: 2,
      notes: 'hold the gate',
      heroes: valid.heroes
    })
    expect(parsed).not.toHaveProperty('user_id')
    expect(parsed).not.toHaveProperty('guild_code')
  })

  it.each([
    ['a missing side', { ...valid, side: undefined }, 'Side'],
    ['an empty name', { ...valid, name: '   ' }, 'name'],
    ['a long name', { ...valid, name: 'x'.repeat(81) }, 'name'],
    ['a fractional priority', { ...valid, priority: 1.5 }, 'Priority'],
    ['priority 100', { ...valid, priority: 100 }, 'Priority'],
    ['long notes', { ...valid, notes: 'x'.repeat(501) }, 'Notes'],
    ['no heroes', { ...valid, heroes: [] }, 'hero'],
    [
      'a bad role',
      { ...valid, heroes: [{ unitId: 'alphaOne', role: 'x' }] },
      'role'
    ],
    [
      'an unknown hero',
      { ...valid, heroes: [{ unitId: 'nobody', role: 'core' }] },
      'Unknown'
    ],
    [
      'a repeated hero',
      {
        ...valid,
        heroes: [
          { unitId: 'alphaOne', role: 'core' },
          { unitId: 'alphaOne', role: 'flex' }
        ]
      },
      'once'
    ]
  ])('rejects %s', (_label, body, fragment) => {
    expect(
      messageOf(() => parsePersonalTeamBody(body, 'create', resolve))
    ).toContain(fragment)
  })

  it('rejects more than fifteen heroes and more than five cores', () => {
    const many = Array.from({ length: 16 }, (_, i) => ({
      unitId: `h${i}`,
      role: 'flex'
    }))
    expect(
      messageOf(() =>
        parsePersonalTeamBody({ ...valid, heroes: many }, 'create', () => 'x')
      )
    ).toContain('At most 15')
    const cores = Array.from({ length: 6 }, (_, i) => ({
      unitId: `c${i}`,
      role: 'core'
    }))
    expect(
      messageOf(() =>
        parsePersonalTeamBody({ ...valid, heroes: cores }, 'create', (id) => id)
      )
    ).toContain('core')
  })

  it('stores the catalog id, so two spellings of a hero collide', () => {
    const canonical = (id: string) =>
      id.toLowerCase() === 'alphaone' ? 'alphaOne' : null
    expect(
      messageOf(() =>
        parsePersonalTeamBody(
          {
            ...valid,
            heroes: [
              { unitId: 'alphaOne', role: 'core' },
              { unitId: 'ALPHAONE', role: 'flex' }
            ]
          },
          'create',
          canonical
        )
      )
    ).toContain('once')
  })

  it('updates only what is sent, and never the side', () => {
    expect(
      parsePersonalTeamBody({ name: 'Renamed' }, 'update', resolve)
    ).toEqual({
      name: 'Renamed'
    })
    expect(
      parsePersonalTeamBody({ priority: null }, 'update', resolve)
    ).toEqual({
      priority: null
    })
    expect(
      messageOf(() => parsePersonalTeamBody({}, 'update', resolve))
    ).toContain('At least one')
    expect(
      messageOf(() =>
        parsePersonalTeamBody({ side: 'offense' }, 'update', resolve)
      )
    ).toContain('side')
  })

  it('treats blank notes as cleared', () => {
    expect(parsePersonalTeamBody({ notes: '  ' }, 'update', resolve)).toEqual({
      notes: null
    })
  })

  it('rejects a body that is not an object', () => {
    expect(
      messageOf(() => parsePersonalTeamBody([], 'create', resolve))
    ).toContain('JSON object')
  })
})

describe('parseTeamId and parseLineBody', () => {
  it('accepts a uuid in any case and rejects anything else', () => {
    expect(parseTeamId(` ${ID_A.toUpperCase()} `)).toBe(ID_A)
    expect(messageOf(() => parseTeamId('1; drop table'))).toContain('UUID')
    expect(messageOf(() => parseTeamId(undefined))).toContain('UUID')
  })

  it('bounds the line to five distinct ids', () => {
    expect(parseLineBody({ teamIds: [ID_A, ID_B] })).toEqual([ID_A, ID_B])
    expect(parseLineBody({ teamIds: [] })).toEqual([])
    const six = Array.from(
      { length: 6 },
      (_, i) => `00000000-0000-4000-8000-00000000000${i}`
    )
    expect(messageOf(() => parseLineBody({ teamIds: six }))).toContain(
      'at most 5'
    )
    expect(messageOf(() => parseLineBody({ teamIds: [ID_A, ID_A] }))).toContain(
      'once'
    )
    expect(messageOf(() => parseLineBody({ teamIds: 'x' }))).toContain(
      'teamIds'
    )
    expect(messageOf(() => parseLineBody(null))).toContain('teamIds')
  })
})

describe('toPersonalTeam', () => {
  it('maps a row, dropping malformed hero entries and the owner', () => {
    const team = toPersonalTeam({
      id: ID_A,
      side: 'defense',
      name: 'Wall one',
      priority: null,
      notes: null,
      heroes: [
        { unitId: 'alphaOne', role: 'core' },
        { unitId: 5, role: 'core' },
        { unitId: 'bravoTwo', role: 'captain' },
        'junk'
      ],
      line_position: 2,
      updated_at: '2026-01-01T00:00:00Z'
    })
    expect(team.heroes).toEqual([{ unitId: 'alphaOne', role: 'core' }])
    expect(team.linePosition).toBe(2)
    expect(team).not.toHaveProperty('user_id')
  })
})

describe('defence line helpers', () => {
  const team = (id: string, side: PersonalTeam['side'], pos: number | null) =>
    ({ id, side, linePosition: pos }) as PersonalTeam

  it('orders only defence teams that hold a position', () => {
    const line = defenceLine([
      team('c', 'defense', 3),
      team('x', 'offense', 1),
      team('a', 'defense', 1),
      team('n', 'defense', null),
      team('b', 'defense', 2)
    ])
    expect(line.map((t) => t.id)).toEqual(['a', 'b', 'c'])
  })

  it('moves one place, and stays put at either end', () => {
    expect(moveInLine(['a', 'b', 'c'], 'b', -1)).toEqual(['b', 'a', 'c'])
    expect(moveInLine(['a', 'b', 'c'], 'b', 1)).toEqual(['a', 'c', 'b'])
    expect(moveInLine(['a', 'b', 'c'], 'a', -1)).toEqual(['a', 'b', 'c'])
    expect(moveInLine(['a', 'b', 'c'], 'c', 1)).toEqual(['a', 'b', 'c'])
    expect(moveInLine(['a', 'b'], 'zzz', 1)).toEqual(['a', 'b'])
  })
})

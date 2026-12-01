import { describe, expect, it } from 'vitest'
import {
  parseSavedTeamBody,
  parseSavedTeamId,
  toSavedTeam
} from '@/app/lib/guild-teams/saved-teams'

const KNOWN = new Set(['alphaOne', 'bravoTwo', 'charlieThree'])
const resolve = (id: string) => (KNOWN.has(id) ? id : null)
const ID = '00000000-0000-4000-8000-0000000000a1'

const valid = {
  name: '  Opening line ',
  heroes: [
    { unitId: 'alphaOne', tier: 'core' },
    { unitId: ' bravoTwo ', tier: 'secondary' }
  ]
}

describe('parseSavedTeamBody', () => {
  it('trims the name and resolves hero ids on create', () => {
    expect(parseSavedTeamBody(valid, 'create', resolve)).toEqual({
      name: 'Opening line',
      heroes: [
        { unitId: 'alphaOne', tier: 'core' },
        { unitId: 'bravoTwo', tier: 'secondary' }
      ]
    })
  })

  it('reads only the listed fields', () => {
    const parsed = parseSavedTeamBody(
      { ...valid, user_id: 'x', id: ID },
      'create',
      resolve
    )
    expect(Object.keys(parsed).sort()).toEqual(['heroes', 'name'])
  })

  it.each([
    ['a missing name', { heroes: valid.heroes }],
    ['a blank name', { ...valid, name: '   ' }],
    ['a long name', { ...valid, name: 'x'.repeat(81) }],
    ['no heroes', { ...valid, heroes: [] }],
    ['too many heroes', { ...valid, heroes: Array(16).fill(valid.heroes[0]) }],
    [
      'an unknown hero',
      { ...valid, heroes: [{ unitId: 'nobody', tier: 'core' }] }
    ],
    [
      'an unknown tier',
      { ...valid, heroes: [{ unitId: 'alphaOne', tier: 'boss' }] }
    ],
    [
      'a repeated hero',
      {
        ...valid,
        heroes: [
          { unitId: 'alphaOne', tier: 'core' },
          { unitId: 'alphaOne', tier: 'tertiary' }
        ]
      }
    ],
    ['a non-object hero', { ...valid, heroes: ['alphaOne'] }]
  ])('rejects %s', (_label, body) => {
    expect(() => parseSavedTeamBody(body, 'create', resolve)).toThrow()
  })

  it('rejects a body that is not an object', () => {
    expect(() => parseSavedTeamBody([], 'create', resolve)).toThrow()
    expect(() => parseSavedTeamBody(null, 'update', resolve)).toThrow()
  })

  it('allows a partial update but not an empty one', () => {
    expect(parseSavedTeamBody({ name: 'New' }, 'update', resolve)).toEqual({
      name: 'New'
    })
    expect(() => parseSavedTeamBody({}, 'update', resolve)).toThrow()
  })
})

describe('parseSavedTeamId', () => {
  it('accepts a UUID and lowercases it', () => {
    expect(parseSavedTeamId(ID.toUpperCase())).toBe(ID)
  })
  it('rejects anything else', () => {
    expect(() => parseSavedTeamId('nope')).toThrow()
    expect(() => parseSavedTeamId(undefined)).toThrow()
  })
})

describe('toSavedTeam', () => {
  it('drops malformed stored heroes and never exposes an owner', () => {
    const team = toSavedTeam({
      id: ID,
      name: 'Line',
      heroes: [
        { unitId: 'alphaOne', tier: 'core' },
        { unitId: 'x', tier: 'boss' },
        'junk'
      ],
      updated_at: '2026-01-01T00:00:00Z'
    })
    expect(team).toEqual({
      id: ID,
      name: 'Line',
      heroes: [{ unitId: 'alphaOne', tier: 'core' }],
      updatedAt: '2026-01-01T00:00:00Z'
    })
  })
})

import { describe, it, expect } from 'vitest'
import { roomData } from '../../../.storybook/fixtures/war-room'
import { statusOf, teamsForSide, matchesTeam } from './team-status'

const data = roomData()
const team = data.teams[0]!
const ranking = data.readiness[0]!
const oneUsed = new Map([[team.heroes[0]!.unitId, 1]])
describe('Shared team readiness', () => {
  it('keeps absent readiness distinct from a failed check', () => {
    expect(statusOf(team, undefined, new Map())).toBe('unknown')
    expect(statusOf(team, { ...ranking, ready: false }, new Map())).toBe(
      'not-ready'
    )
    expect(statusOf(team, ranking, new Map())).toBe('ready')
  })
  it('distinguishes a single used core from all cores, ignoring machines and flexible options', () => {
    const group = {
      ...team,
      heroes: [...team.heroes, { unitId: 'guest', role: 'flex' as const }]
    }
    const nonCore = new Map(
      team.heroes.filter((t) => t.role !== 'core').map((u) => [u.unitId, 1])
    )
    nonCore.set('guest', 2)
    expect(statusOf(group, ranking, nonCore)).toBe('ready')
    expect(statusOf(group, ranking, oneUsed)).toBe('partial')
    expect(statusOf(group, undefined, oneUsed)).toBe('unknown')
    const core = new Map(
      team.heroes.filter((u) => u.role === 'core').map((u) => [u.unitId, 1])
    )
    expect(statusOf(group, undefined, core)).toBe('used')
    expect(statusOf({ ...team, heroes: [] }, undefined, new Map())).toBe(
      'unknown'
    )
  })
  it('checks only the chosen side and searches across names, notes, heroes and intended opponents', () => {
    const rows = teamsForSide(data.teams, 'offense')
    expect(rows).toHaveLength(6)
    expect(teamsForSide(data.teams, 'defense')).toHaveLength(2)
    expect(matchesTeam(team, '  frontline  ', undefined)).toBe(true)
    expect(matchesTeam(team, 'front row', undefined)).toBe(true)
    expect(matchesTeam(team, 'ultraCalgar', undefined)).toBe(true)
    expect(matchesTeam(team, 'medicae', undefined)).toBe(false)
  })
})

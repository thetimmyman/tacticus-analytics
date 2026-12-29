import { describe, it, expect } from 'vitest'
import {
  analysisHref,
  linkedTeam,
  teamReport,
  validAttack
} from '@/app/lib/war/team-analysis'
import {
  analyzeAttacks,
  summarizeTeam,
  type Attack
} from '@/app/lib/war/read-team-analysis'
import { registerWasmSolver } from '@/packages/solver-core/src/wasmLoader'

const ids = ['alpha', 'bravo', 'charlie', 'delta', 'echo']
const attack: Attack = {
  id: 'one',
  attacker_units_json: ids.map((unitId) => ({ unitId })),
  defender_units_json: [{ unitId: 'left' }, { heroKey: 'right' }],
  attempt_debuff: 0,
  attempt_result: 'win',
  score_earned: 0,
  zone_type: 'ComsStation'
}

describe('Guild attack history', () => {
  it('keeps the selected raid season independent of the exact five attackers', () => {
    const href = analysisHref(ids, '112')
    expect(href).toBe(
      '/wars/analyze/team?team=alpha%2Cbravo%2Ccharlie%2Cdelta%2Cecho&season=112'
    )
    expect(
      linkedTeam(new URLSearchParams(href!.split('?')[1]).get('team'))
    ).toEqual(ids)
    expect(linkedTeam(null)).toEqual([])
    expect(analysisHref(ids, null)).not.toContain('season')
  })
  it.each(
    [
      ids.slice(1),
      [...ids, 'extra'],
      ['abc', ...ids.slice(1, 4), 'abc'],
      ['', ...ids.slice(1)],
      ['bad&key', ...ids.slice(1)],
      ['a,b', ...ids.slice(1)]
    ].map((keys) => ({ keys }))
  )(
    'requires five different keys from a lineup or URL, got $keys',
    ({ keys }) => {
      expect(validAttack(keys)).toBe(false)
      expect(analysisHref(keys, '112')).toBeUndefined()
      expect(linkedTeam(keys.join(','))).toEqual([])
    }
  )
  it('recognizes different key formats and order, counts a battle once, and rejects other teams', () => {
    const mixed = [
      { heroKey: 'echo' },
      { unitId: 'delta' },
      { id: 'alpha' },
      { unitId: 'bravo' },
      { heroKey: 'charlie' }
    ]
    const r = summarizeTeam(ids, [
      attack,
      attack,
      {
        ...attack,
        id: 'two',
        attacker_units_json: mixed,
        attempt_result: 'loss',
        score_earned: 200
      },
      ...[
        mixed.slice(1),
        [...mixed, { id: 'extra' }],
        [...mixed.slice(1), { unitId: 'delta' }],
        null,
        [...mixed.slice(1), {}]
      ].map((attacker_units_json, i) => ({
        ...attack,
        id: 'other-' + i,
        attacker_units_json
      }))
    ])
    expect(teamReport.parse(r)).toEqual(r)
    expect(r).toMatchObject({
      totalUsed: 2,
      wins: 1,
      losses: 1,
      winRate: 50,
      avgScore: 100
    })
    expect(r.zoneBreakdown).toEqual([
      { zoneType: 'ComsStation', uses: 2, winRate: 50 }
    ])
    expect(r.debuffBreakdown).toEqual([
      { debuffLevel: '0', uses: 2, winRate: 50 }
    ])
  })
  it('respects surviving defenders, separates unknown outcomes and debuffs, and groups the same defense across positions', () => {
    const r = summarizeTeam(ids, [
      attack,
      {
        ...attack,
        id: 'two',
        attempt_debuff: null,
        defender_units_json: [
          { id: 'right', remainingHPAfter: '1' },
          { heroKey: 'left' }
        ],
        score_earned: null
      },
      {
        ...attack,
        id: 'three',
        attempt_result: null,
        zone_type: null,
        defender_units_json: null,
        score_earned: null
      }
    ])
    expect(r).toMatchObject({
      totalUsed: 3,
      wins: 1,
      losses: 1,
      winRate: 33.3,
      avgScore: 0
    })
    expect(r.matchups).toEqual([
      { defenderTeam: 'left,right', uses: 2, winRate: 50 }
    ])
    expect(r.zoneBreakdown).toEqual([
      { zoneType: 'ComsStation', uses: 2, winRate: 50 },
      { zoneType: null, uses: 1, winRate: 0 }
    ])
    expect(r.debuffBreakdown).toEqual([
      { debuffLevel: '0', uses: 2, winRate: 50 },
      { debuffLevel: null, uses: 1, winRate: 0 }
    ])
  })
  it('omits incomplete defender lists and preserves an unrecorded score', () => {
    const r = summarizeTeam(ids, [
      {
        ...attack,
        defender_units_json: [{ unitId: 'left' }, {}],
        score_earned: null
      }
    ])
    expect(r.matchups).toEqual([])
    expect(r.avgScore).toBeNull()
    expect(summarizeTeam(ids, [])).toMatchObject({
      totalUsed: 0,
      zoneBreakdown: [],
      debuffBreakdown: [],
      matchups: []
    })
  })
})

it('batches large histories once and falls back on invalid solver output', async () => {
  const rows = Array.from({ length: 1024 }, (_, i) => ({
    ...attack,
    id: String(i),
    attacker_units_json:
      i === 0
        ? ids.map((id) => ({ id, heroKey: 'other' }))
        : attack.attacker_units_json
  }))
  rows.push({ ...attack, id: '0', score_earned: 1024 })
  let calls = 0
  registerWasmSolver({
    solve_raid_assignments_json: String,
    war_team: () => {
      calls++
      return new Float64Array(0)
    }
  })
  try {
    expect(await analyzeAttacks(ids, [attack])).toEqual(
      summarizeTeam(ids, [attack])
    )
    expect(await analyzeAttacks(ids, rows)).toMatchObject({
      totalUsed: 1024,
      wins: 1024,
      avgScore: 1
    })
    expect(calls).toBe(1)
  } finally {
    registerWasmSolver(null)
  }
})

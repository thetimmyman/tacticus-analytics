import { describe, it, expect } from 'vitest'
import {
  autoAssign,
  clearLayout,
  placements,
  movePlayer,
  removePlayer,
  planChanges,
  sortByLive,
  updateFromLive,
  reviewSave,
  levelFor,
  uniqueRoster,
  type Plan
} from '@/app/(dashboard)/wars/_components/zone-plan'
const names = ['One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven']
const members = names.map((display_name, i) => ({
  display_name,
  player_level: i + 15,
  avatar_unit_id: null
}))
const zones = [
  { zoneId: 'Left', recommendedPower: 40 },
  { zoneId: 'Mid', recommendedPower: 20 },
  { zoneId: 'Right', recommendedPower: 80 }
]
const initial: Plan = new Map([
  ['Left', ['One', 'Two']],
  ['Mid', ['Three']],
  ['Other', ['Four']]
])
describe('Zone plan', () => {
  it('moves once, rejects a full destination before removing the source, and skips a no-op', () => {
    expect(movePlayer(initial, 'Three', 'Left')).toBe(initial)
    expect(movePlayer(initial, 'One', 'Left')).toBe(initial)
    const plan = movePlayer(initial, 'One', 'Mid')
    expect(placements(plan, 'One')).toEqual(['Mid'])
    expect(plan.get('Left')).toEqual(['Two'])
    expect(plan.get('Mid')).toEqual(['Three', 'One'])
    expect(planChanges(initial, plan)).toEqual([
      { zoneId: 'Left', before: ['One', 'Two'], after: ['Two'] },
      { zoneId: 'Mid', before: ['Three'], after: ['Three', 'One'] }
    ])
    expect(initial.get('Left')).toEqual(['One', 'Two'])
  })
  it('clears the last occupant explicitly, with unrelated layouts preserved', () => {
    const plan = removePlayer(initial, 'Three', 'Mid')
    expect(planChanges(initial, plan)).toEqual([
      { zoneId: 'Mid', before: ['Three'], after: [] }
    ])
    const cleared = clearLayout(plan, zones)
    expect(cleared.get('Other')).toEqual(['Four'])
    expect(planChanges(initial, cleared)).toHaveLength(2)
  })
  it('fills only vacancies in power order or rebuilds with the filtered roster, protecting positions outside the layout', () => {
    const filled = autoAssign(initial, zones, members, 'fill')
    expect(filled.get('Left')).toEqual(['One', 'Two'])
    expect(filled.get('Right')).toEqual(['Seven', 'Six'])
    expect(filled.get('Mid')).toEqual(['Three', 'Five'])
    expect(filled.get('Other')).toEqual(['Four'])
    const rebuilt = autoAssign(initial, zones, members.slice(0, 4), 'replace')
    expect(rebuilt.get('Right')).toEqual(['Three', 'Two'])
    expect(rebuilt.get('Left')).toEqual(['One'])
    expect(rebuilt.get('Mid')).toEqual([])
    expect(rebuilt.get('Other')).toEqual(['Four'])
  })
  it('does not choose between people who have the same stored name, and distinguishes unknown levels from low levels', () => {
    const roster = uniqueRoster([
      ...members,
      members[0]!,
      { display_name: null, player_level: 100, avatar_unit_id: null }
    ])
    expect(roster.members.map((p) => p.display_name)).toEqual(names.slice(1))
    expect(roster.duplicates).toEqual(['One'])
    expect(levelFor([])).toBeNull()
    expect(levelFor(members)).toEqual({ level: 1, average: 18 })
    expect(levelFor([{ player_level: 70 }, { player_level: null }])).toEqual({
      level: 5,
      average: 70
    })
  })
  it('reorders reported positions and fills unknown positions without collisions', () => {
    const layout = sortByLive(zones, [
      { zone_type: 'Right', zone_number: 1 },
      { zone_type: 'Missing', zone_number: 2 }
    ])
    expect(layout.map((z) => z.zoneId)).toEqual(['Right', 'Left', 'Mid'])
    expect(zones[0]?.zoneId).toBe('Left')
  })
  it('copies only matched live zones and clears reported vacancies without duplicating players', () => {
    const live = [
      { zone_type: 'Right', assigned_players: ['Two'] },
      { zone_type: 'Mid', assigned_players: [] }
    ]
    const plan = updateFromLive(initial, live, zones)!
    expect(plan.get('Left')).toEqual(['One'])
    expect(plan.get('Right')).toEqual(['Two'])
    expect(plan.get('Mid')).toEqual([])
    expect(plan.get('Other')).toEqual(['Four'])
    expect(
      updateFromLive(
        initial,
        [...live, { zone_type: 'Left', assigned_players: ['Two'] }],
        zones
      )
    ).toBeNull()
    expect(
      updateFromLive(
        initial,
        [...live, { zone_type: 'Missing', assigned_players: [] }],
        zones
      )
    ).toBeNull()
    expect(
      updateFromLive(
        initial,
        [{ zone_type: 'Mid', assigned_players: ['One', 'Two', 'Three'] }],
        zones
      )
    ).toBeNull()
  })
  it('stops a stale save, accepts an already applied edit, and preserves concurrent edits in other zones', () => {
    const draft = movePlayer(initial, 'One', 'Right')
    const changes = planChanges(initial, draft)
    expect(
      reviewSave(new Map(initial).set('Right', ['Five']), changes)
    ).toBeNull()
    expect(reviewSave(draft, changes)?.writes).toHaveLength(0)
    const safe = reviewSave(new Map(initial).set('Mid', ['Five']), changes)
    expect(safe?.writes).toHaveLength(2)
    expect(safe?.merged.get('Mid')).toEqual(['Five'])
    expect(safe?.merged.get('Right')).toEqual(['One'])
    expect(
      reviewSave(new Map(initial).set('Mid', ['One', 'Three']), changes)
    ).toBeNull()
  })
})

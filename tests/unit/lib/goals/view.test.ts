import { describe, it, expect } from 'vitest'
import type { Goal } from '@/app/lib/goals/model'
import {
  dueDays,
  applyProgress,
  displayPercent,
  visibleGoals
} from '@/app/(dashboard)/goals/goal-view'
const goal: Goal = {
  id: 'example',
  title: 'Last hit',
  target: 1000,
  current: 999.5,
  unit: 'damage',
  note: 'Reminder',
  done: false,
  dueDate: '2028-02-29',
  createdAt: '2028-02-24T01:00:00Z',
  completedAt: null
}
describe('personal goal views', () => {
  it('includes today through the last due-soon date in the local calendar', () => {
    const days = dueDays('2028-02-26', [
      goal,
      { ...goal, done: true },
      { ...goal, dueDate: '2028-03-04' }
    ])
    expect(days).toHaveLength(8)
    expect(days[3]).toMatchObject({ date: '2028-02-29', count: 1 })
    expect(days.at(-1)).toMatchObject({ date: '2028-03-04', count: 1 })
    expect(dueDays('2028-03-11', []).at(-1)?.date).toBe('2028-03-18')
  })
  it('searches notes and titles, keeps saved order and puts undated work last', () => {
    const today = '2028-02-26'
    const noDate = { ...goal, id: 'later', dueDate: null, title: 'Later' }
    const past = {
      ...goal,
      id: 'past',
      dueDate: '2027-12-13',
      title: 'Past',
      note: ''
    }
    const rows = [noDate, goal, past]
    const view = { scope: 'all', query: '', order: 'due' } as const
    expect(visibleGoals(rows, view, today)).toEqual([past, goal, noDate])
    expect(visibleGoals(rows, { ...view, scope: 'soon' }, today)).toEqual([
      goal
    ])
    expect(visibleGoals(rows, { ...view, scope: '2028-02-29' }, today)).toEqual(
      [goal]
    )
    expect(visibleGoals(rows, { ...view, query: ' RemINder ' }, today)).toEqual(
      [goal, noDate]
    )
    expect(rows).toEqual([noDate, goal, past])
  })
  it('shows full progress only after reaching the target', () => {
    expect(displayPercent(goal)).toBe(99)
    expect(displayPercent({ ...goal, current: 1001 })).toBe(100)
    expect(displayPercent({ ...goal, current: null })).toBe(0)
    expect(displayPercent({ ...goal, target: null })).toBeNull()
  })
  it('can set or increment a manual amount and validates the resulting value', () => {
    expect(applyProgress(goal, 'add', '0.5')).toEqual({ current: 1000 })
    expect(applyProgress({ ...goal, current: 0.1 }, 'add', '0.2')).toEqual({
      current: 0.3
    })
    expect(applyProgress(goal, 'set', '0')).toEqual({ current: 0 })
    expect(applyProgress(goal, 'set', '1,345.2')).toEqual({ current: 1345.2 })
    expect(applyProgress(goal, 'add', '-1')).toHaveProperty('error')
    expect(applyProgress(goal, 'add', '')).toHaveProperty('error')
    expect(applyProgress(goal, 'add', '1000000000000')).toHaveProperty('error')
  })
})

import { describe, expect, it } from 'vitest'
import {
  EMPTY_DRAFT,
  MAX_GOALS,
  MAX_NOTE_LENGTH,
  MAX_NUMBER,
  MAX_TITLE_LENGTH,
  MAX_UNIT_LENGTH,
  addGoal,
  canMoveGoal,
  deleteGoal,
  draftFromGoal,
  dueStatus,
  goalProgress,
  isValidDateKey,
  localDateKey,
  moveGoal,
  parseDraft,
  setGoalDone,
  splitGoals,
  updateGoal,
  type Goal
} from '@/app/lib/goals/model'

const NOW = new Date('2026-03-10T12:00:00.000Z')

function goal(id: string, overrides: Partial<Goal> = {}): Goal {
  return {
    id,
    title: `Goal ${id}`,
    target: null,
    unit: '',
    current: null,
    dueDate: null,
    note: '',
    done: false,
    createdAt: '2026-03-01T00:00:00.000Z',
    completedAt: null,
    ...overrides
  }
}

function ok(draft: Partial<typeof EMPTY_DRAFT>) {
  const result = parseDraft({ ...EMPTY_DRAFT, ...draft })
  if (!result.ok) throw new Error(JSON.stringify(result.errors))
  return result.fields
}

function errors(draft: Partial<typeof EMPTY_DRAFT>) {
  const result = parseDraft({ ...EMPTY_DRAFT, ...draft })
  if (result.ok) throw new Error('expected errors')
  return result.errors
}

describe('parseDraft', () => {
  it('accepts a title alone', () => {
    expect(ok({ title: '  Beat the boss  ' })).toEqual({
      title: 'Beat the boss',
      target: null,
      unit: '',
      current: null,
      dueDate: null,
      note: ''
    })
  })

  it('collapses inner whitespace in the title and unit', () => {
    const fields = ok({ title: 'A   B', target: '5', unit: 'raid   tokens' })
    expect(fields.title).toBe('A B')
    expect(fields.unit).toBe('raid tokens')
  })

  it('parses numbers with commas and decimals', () => {
    const fields = ok({
      title: 'T',
      target: '1,500',
      current: '12.5',
      unit: 'x'
    })
    expect(fields.target).toBe(1500)
    expect(fields.current).toBe(12.5)
  })

  it('requires a title', () => {
    expect(errors({ title: '   ' }).title).toMatch(/title/i)
  })

  it('limits title, unit and note length', () => {
    expect(errors({ title: 'a'.repeat(MAX_TITLE_LENGTH + 1) }).title).toMatch(
      String(MAX_TITLE_LENGTH)
    )
    expect(
      errors({ title: 'T', unit: 'a'.repeat(MAX_UNIT_LENGTH + 1) }).unit
    ).toMatch(String(MAX_UNIT_LENGTH))
    expect(
      errors({ title: 'T', note: 'a'.repeat(MAX_NOTE_LENGTH + 1) }).note
    ).toMatch(String(MAX_NOTE_LENGTH))
    expect(() => ok({ title: 'a'.repeat(MAX_TITLE_LENGTH) })).not.toThrow()
  })

  it.each(['abc', '-3', '1e5', '1.2.3', 'NaN', 'Infinity'])(
    'rejects %s as a number',
    (text) => {
      expect(errors({ title: 'T', target: text }).target).toMatch(/number/i)
      expect(errors({ title: 'T', current: text }).current).toMatch(/number/i)
    }
  )

  it('rejects a zero target and an enormous number', () => {
    expect(errors({ title: 'T', target: '0' }).target).toMatch(
      /greater than zero/
    )
    expect(
      errors({ title: 'T', current: String(MAX_NUMBER + 1) }).current
    ).toMatch(/less than/)
  })

  it('allows current above target', () => {
    expect(ok({ title: 'T', target: '5', current: '9' }).current).toBe(9)
  })

  it('validates due dates as real calendar dates', () => {
    expect(ok({ title: 'T', dueDate: '2026-02-28' }).dueDate).toBe('2026-02-28')
    expect(errors({ title: 'T', dueDate: '2026-02-30' }).dueDate).toBeTruthy()
    expect(errors({ title: 'T', dueDate: '10/03/2026' }).dueDate).toBeTruthy()
  })

  it('drops a unit that has no number to describe', () => {
    expect(ok({ title: 'T', unit: 'levels' }).unit).toBe('')
  })

  it('reports every bad field at once', () => {
    const found = errors({ title: '', target: 'x', dueDate: 'nope' })
    expect(Object.keys(found).sort()).toEqual(['dueDate', 'target', 'title'])
  })
})

describe('isValidDateKey', () => {
  it('handles leap days and range', () => {
    expect(isValidDateKey('2028-02-29')).toBe(true)
    expect(isValidDateKey('2027-02-29')).toBe(false)
    expect(isValidDateKey('1999-01-01')).toBe(false)
    expect(isValidDateKey('2026-13-01')).toBe(false)
    expect(isValidDateKey('2026-1-1')).toBe(false)
  })
})

describe('draftFromGoal', () => {
  it('round-trips through parseDraft', () => {
    const original = goal('a', {
      target: 20,
      unit: 'levels',
      current: 4,
      dueDate: '2026-04-01',
      note: 'n'
    })
    const fields = ok(draftFromGoal(original))
    expect({ ...original, ...fields }).toEqual(original)
  })
})

describe('list operations', () => {
  const ctx = { now: NOW, newId: () => 'new-id' }

  it('adds a goal at the end with generated fields', () => {
    const result = addGoal([goal('a')], ok({ title: 'Fresh' }), ctx)
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.goals.map((g) => g.id)).toEqual(['a', 'new-id'])
    expect(result.goals[1]).toMatchObject({
      title: 'Fresh',
      done: false,
      completedAt: null,
      createdAt: NOW.toISOString()
    })
  })

  it('refuses to exceed the goal limit with a clear message', () => {
    const full = Array.from({ length: MAX_GOALS }, (_, i) => goal(`g${i}`))
    const result = addGoal(full, ok({ title: 'One more' }), ctx)
    expect(result).toEqual({
      ok: false,
      message: expect.stringContaining(String(MAX_GOALS))
    })
  })

  it('does not mutate its input', () => {
    const input = Object.freeze([Object.freeze(goal('a'))])
    expect(() => updateGoal(input, 'a', ok({ title: 'B' }))).not.toThrow()
    expect(() => setGoalDone(input, 'a', true, NOW)).not.toThrow()
    expect(() => deleteGoal(input, 'a')).not.toThrow()
    expect(() => moveGoal(input, 'a', 'down')).not.toThrow()
  })

  it('updates only the matching goal and keeps identity fields', () => {
    const list = [goal('a'), goal('b')]
    const next = updateGoal(
      list,
      'b',
      ok({ title: 'Renamed', target: '3', unit: 'x' })
    )
    expect(next[0]).toBe(list[0])
    expect(next[1]).toMatchObject({
      id: 'b',
      title: 'Renamed',
      target: 3,
      createdAt: list[1].createdAt
    })
  })

  it('marks done with a time, and reopening clears it', () => {
    const done = setGoalDone([goal('a')], 'a', true, NOW)
    expect(done[0]).toMatchObject({
      done: true,
      completedAt: NOW.toISOString()
    })
    const reopened = setGoalDone(done, 'a', false, NOW)
    expect(reopened[0]).toMatchObject({ done: false, completedAt: null })
  })

  it('deletes by id and ignores unknown ids', () => {
    expect(deleteGoal([goal('a'), goal('b')], 'a').map((g) => g.id)).toEqual([
      'b'
    ])
    expect(deleteGoal([goal('a')], 'zzz')).toHaveLength(1)
  })

  it('splits active and completed in list order', () => {
    const { active, completed } = splitGoals([
      goal('a'),
      goal('b', { done: true }),
      goal('c')
    ])
    expect(active.map((g) => g.id)).toEqual(['a', 'c'])
    expect(completed.map((g) => g.id)).toEqual(['b'])
  })
})

describe('moveGoal', () => {
  const ids = (list: Goal[]) => list.map((g) => g.id)

  it('moves up and down', () => {
    const list = [goal('a'), goal('b'), goal('c')]
    expect(ids(moveGoal(list, 'b', 'up'))).toEqual(['b', 'a', 'c'])
    expect(ids(moveGoal(list, 'b', 'down'))).toEqual(['a', 'c', 'b'])
  })

  it('does nothing at the ends or for unknown ids', () => {
    const list = [goal('a'), goal('b')]
    expect(ids(moveGoal(list, 'a', 'up'))).toEqual(['a', 'b'])
    expect(ids(moveGoal(list, 'b', 'down'))).toEqual(['a', 'b'])
    expect(ids(moveGoal(list, 'x', 'up'))).toEqual(['a', 'b'])
  })

  it('passes over goals in the other section so one click moves one visible place', () => {
    const list = [goal('a'), goal('d1', { done: true }), goal('b'), goal('c')]
    expect(ids(moveGoal(list, 'b', 'up'))).toEqual(['b', 'd1', 'a', 'c'])
    expect(ids(moveGoal(list, 'a', 'down'))).toEqual(['b', 'd1', 'a', 'c'])
  })

  it('reports whether a move is possible within the section', () => {
    const list = [goal('a'), goal('d1', { done: true }), goal('b')]
    expect(canMoveGoal(list, 'a', 'up')).toBe(false)
    expect(canMoveGoal(list, 'a', 'down')).toBe(true)
    expect(canMoveGoal(list, 'd1', 'up')).toBe(false)
    expect(canMoveGoal(list, 'd1', 'down')).toBe(false)
    expect(canMoveGoal(list, 'zzz', 'down')).toBe(false)
  })
})

describe('goalProgress', () => {
  it('has no percent without a target', () => {
    expect(goalProgress(goal('a', { current: 3 }))).toEqual({
      percent: null,
      reached: false,
      tracked: true
    })
  })

  it('computes a percent and clamps it', () => {
    expect(goalProgress(goal('a', { target: 40, current: 10 })).percent).toBe(
      25
    )
    const over = goalProgress(goal('a', { target: 10, current: 25 }))
    expect(over).toMatchObject({ percent: 100, reached: true })
  })

  it('treats nothing entered as zero but not tracked', () => {
    expect(goalProgress(goal('a', { target: 10 }))).toEqual({
      percent: 0,
      reached: false,
      tracked: false
    })
    expect(goalProgress(goal('a', { target: 10, current: 0 })).tracked).toBe(
      true
    )
  })
})

describe('dueStatus', () => {
  const today = '2026-03-10'
  const status = (dueDate: string | null, done = false) =>
    dueStatus(goal('a', { dueDate, done }), today)

  it('returns null without a date or when done', () => {
    expect(status(null)).toBeNull()
    expect(status('2026-03-01', true)).toBeNull()
  })

  it('names overdue, today, tomorrow, soon and later', () => {
    expect(status('2026-03-09')).toMatchObject({
      state: 'overdue',
      days: -1,
      label: 'Overdue by 1 day'
    })
    expect(status('2026-03-05')).toMatchObject({ label: 'Overdue by 5 days' })
    expect(status('2026-03-10')).toMatchObject({
      state: 'today',
      label: 'Due today'
    })
    expect(status('2026-03-11')).toMatchObject({
      state: 'soon',
      label: 'Due tomorrow'
    })
    expect(status('2026-03-17')).toMatchObject({
      state: 'soon',
      label: 'Due in 7 days'
    })
    expect(status('2026-03-18')).toMatchObject({
      state: 'later',
      label: 'Due in 8 days'
    })
  })

  it('counts across month and year ends', () => {
    expect(
      dueStatus(goal('a', { dueDate: '2027-01-02' }), '2026-12-31')
    ).toMatchObject({
      days: 2
    })
  })
})

describe('localDateKey', () => {
  it('uses the local calendar date with zero padding', () => {
    expect(localDateKey(new Date(2026, 0, 5, 23, 59))).toBe('2026-01-05')
  })
})

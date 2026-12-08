import { describe, expect, it } from 'vitest'
import {
  EXPORT_KIND,
  MAX_IMPORT_CHARS,
  exportFileName,
  exportGoalsJson,
  mergeImportedGoals,
  parseGoalsImport
} from '@/app/lib/goals/transfer'
import { MAX_GOALS, type Goal } from '@/app/lib/goals/model'
import { goalProblem, parseGoalArray } from '@/app/lib/goals/validate'

const NOW = new Date(2026, 2, 10, 9, 30)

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

const file = (overrides: Record<string, unknown> = {}) =>
  JSON.stringify({
    kind: EXPORT_KIND,
    version: 1,
    exportedAt: NOW.toISOString(),
    goals: [goal('a')],
    ...overrides
  })

describe('export', () => {
  it('names the file by local date', () => {
    expect(exportFileName(NOW)).toBe('tacticus-goals-2026-03-10.json')
  })

  it('round-trips through import', () => {
    const goals = [
      goal('a', { target: 5, unit: 'x', current: 1, dueDate: '2026-05-01' }),
      goal('b', { done: true, completedAt: '2026-03-02T00:00:00.000Z' })
    ]
    const result = parseGoalsImport(exportGoalsJson(goals, NOW))
    expect(result).toEqual({ ok: true, goals })
  })
})

describe('parseGoalsImport rejections', () => {
  const message = (text: string) => {
    const result = parseGoalsImport(text)
    if (result.ok) throw new Error('expected rejection')
    return result.message
  }

  it('rejects non-JSON', () => {
    expect(message('hello')).toMatch(/not valid JSON/)
  })

  it.each(['[]', '"text"', '42', 'null'])('rejects %s', (text) => {
    expect(message(text)).toMatch(/not a goals export/)
  })

  it('rejects another kind of file or extra top-level keys', () => {
    expect(message(file({ kind: 'something-else' }))).toMatch(
      /not a goals export/
    )
    expect(message(file({ extra: 1 }))).toMatch(/not a goals export/)
  })

  it('rejects other versions', () => {
    expect(message(file({ version: 2 }))).toMatch(/different version/)
  })

  it('rejects oversize input before parsing', () => {
    expect(message(' '.repeat(MAX_IMPORT_CHARS + 1))).toMatch(/too large/)
  })

  it('rejects more than the goal limit', () => {
    const goals = Array.from({ length: MAX_GOALS + 1 }, (_, i) => goal(`g${i}`))
    expect(message(file({ goals }))).toMatch(String(MAX_GOALS))
  })

  it('names the first bad goal', () => {
    expect(
      message(file({ goals: [goal('a'), { ...goal('b'), title: '' }] }))
    ).toMatch(/Goal 2 has an invalid title/)
  })

  it('rejects unknown goal fields, missing fields and wrong types', () => {
    expect(message(file({ goals: [{ ...goal('a'), admin: true }] }))).toMatch(
      /unexpected field/
    )
    const { note: _note, ...missing } = goal('a')
    expect(message(file({ goals: [missing] }))).toMatch(/missing "note"/)
    expect(message(file({ goals: [{ ...goal('a'), target: '5' }] }))).toMatch(
      /invalid target/
    )
    expect(message(file({ goals: [{ ...goal('a'), done: 'yes' }] }))).toMatch(
      /invalid done/
    )
  })

  it('rejects repeated ids', () => {
    expect(message(file({ goals: [goal('a'), goal('a')] }))).toMatch(
      /repeats an id/
    )
  })

  it('rejects script-like ids and prototype-style keys', () => {
    expect(message(file({ goals: [goal('<img onerror=1>')] }))).toMatch(
      /invalid id/
    )
    const polluted = `{"kind":"${EXPORT_KIND}","version":1,"goals":[{"__proto__":{"x":1}}]}`
    expect(parseGoalsImport(polluted).ok).toBe(false)
  })

  it('rejects inconsistent completion fields', () => {
    expect(message(file({ goals: [goal('a', { done: true })] }))).toMatch(
      /completed time/
    )
    expect(
      message(
        file({ goals: [goal('a', { completedAt: '2026-03-02T00:00:00Z' })] })
      )
    ).toMatch(/not done/)
  })

  it('rejects out-of-range numbers and bad dates', () => {
    expect(message(file({ goals: [goal('a', { target: 0 })] }))).toMatch(
      /target/
    )
    expect(message(file({ goals: [goal('a', { current: -1 })] }))).toMatch(
      /current/
    )
    expect(
      message(file({ goals: [goal('a', { dueDate: '2026-02-31' })] }))
    ).toMatch(/due date/)
  })
})

describe('validate helpers', () => {
  it('accepts a well-formed goal', () => {
    expect(goalProblem(goal('a'))).toBeNull()
  })
  it('requires a list', () => {
    expect(parseGoalArray({})).toEqual({
      ok: false,
      message: expect.stringContaining('not a list')
    })
  })
})

describe('mergeImportedGoals', () => {
  it('appends new goals and skips ones already present', () => {
    const result = mergeImportedGoals([goal('a')], [goal('a'), goal('b')])
    expect(result).toEqual({
      ok: true,
      goals: [goal('a'), goal('b')],
      added: 1,
      skipped: 1
    })
  })

  it('is idempotent', () => {
    const once = mergeImportedGoals([], [goal('a')])
    if (!once.ok) throw new Error('unexpected')
    const twice = mergeImportedGoals(once.goals, [goal('a')])
    expect(twice).toMatchObject({ ok: true, added: 0, skipped: 1 })
  })

  it('refuses to pass the limit and says so', () => {
    const existing = Array.from({ length: MAX_GOALS }, (_, i) => goal(`e${i}`))
    const result = mergeImportedGoals(existing, [goal('new')])
    expect(result).toEqual({
      ok: false,
      message: expect.stringContaining(String(MAX_GOALS))
    })
  })
})

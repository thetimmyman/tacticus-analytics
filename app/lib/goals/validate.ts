import {
  MAX_GOALS,
  MAX_NOTE_LENGTH,
  MAX_TITLE_LENGTH,
  MAX_UNIT_LENGTH,
  isValidDateKey,
  isValidNumber,
  type Goal
} from './model'

const GOAL_KEYS: readonly string[] = [
  'id',
  'title',
  'target',
  'unit',
  'current',
  'dueDate',
  'note',
  'done',
  'createdAt',
  'completedAt'
]

const ID_PATTERN = /^[A-Za-z0-9_-]{1,64}$/

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isIsoTimestamp(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    value.length <= 40 &&
    /^\d{4}-\d{2}-\d{2}T/.test(value) &&
    !Number.isNaN(Date.parse(value))
  )
}

/**
 * Returns the reason a value is not a stored goal, or null when it is one.
 * Strict: unknown keys, wrong types and out-of-range values all fail.
 */
export function goalProblem(value: unknown): string | null {
  if (!isRecord(value)) return 'is not an object'
  const extra = Object.keys(value).find((key) => !GOAL_KEYS.includes(key))
  if (extra !== undefined) return 'has an unexpected field'
  const missing = GOAL_KEYS.find((key) => !(key in value))
  if (missing !== undefined) return `is missing "${missing}"`

  const { id, title, target, unit, current, dueDate, note, done } = value
  if (typeof id !== 'string' || !ID_PATTERN.test(id)) return 'has an invalid id'
  if (
    typeof title !== 'string' ||
    title.trim() === '' ||
    title.length > MAX_TITLE_LENGTH
  ) {
    return 'has an invalid title'
  }
  if (target !== null && (!isValidNumber(target) || target <= 0)) {
    return 'has an invalid target'
  }
  if (typeof unit !== 'string' || unit.length > MAX_UNIT_LENGTH) {
    return 'has an invalid unit'
  }
  if (current !== null && !isValidNumber(current))
    return 'has an invalid current value'
  if (
    dueDate !== null &&
    (typeof dueDate !== 'string' || !isValidDateKey(dueDate))
  ) {
    return 'has an invalid due date'
  }
  if (typeof note !== 'string' || note.length > MAX_NOTE_LENGTH) {
    return 'has an invalid note'
  }
  if (typeof done !== 'boolean') return 'has an invalid done flag'
  if (!isIsoTimestamp(value.createdAt)) return 'has an invalid created time'
  if (done) {
    if (!isIsoTimestamp(value.completedAt))
      return 'has an invalid completed time'
  } else if (value.completedAt !== null) {
    return 'has a completed time but is not done'
  }
  return null
}

export function isGoal(value: unknown): value is Goal {
  return goalProblem(value) === null
}

export type GoalArrayResult =
  { ok: true; goals: Goal[] } | { ok: false; message: string }

/** Strict list check used by import: any bad entry rejects the whole list. */
export function parseGoalArray(value: unknown): GoalArrayResult {
  if (!Array.isArray(value)) {
    return { ok: false, message: 'The goals in this file are not a list.' }
  }
  if (value.length > MAX_GOALS) {
    return {
      ok: false,
      message: `This file has ${value.length} goals; the limit is ${MAX_GOALS}.`
    }
  }
  const seen = new Set<string>()
  for (let index = 0; index < value.length; index += 1) {
    const problem = goalProblem(value[index])
    if (problem) {
      return { ok: false, message: `Goal ${index + 1} ${problem}.` }
    }
    const id = (value[index] as Goal).id
    if (seen.has(id)) {
      return { ok: false, message: `Goal ${index + 1} repeats an id.` }
    }
    seen.add(id)
  }
  return { ok: true, goals: value as Goal[] }
}

/**
 * Tolerant read for data already in this browser: keeps the goals that are
 * valid, drops the rest, and reports how many were dropped.
 */
export function salvageGoals(value: unknown): {
  goals: Goal[]
  dropped: number
} {
  if (!Array.isArray(value)) return { goals: [], dropped: 0 }
  const seen = new Set<string>()
  const goals: Goal[] = []
  let dropped = 0
  for (const entry of value) {
    if (isGoal(entry) && !seen.has(entry.id) && goals.length < MAX_GOALS) {
      seen.add(entry.id)
      goals.push(entry)
    } else {
      dropped += 1
    }
  }
  return { goals, dropped }
}

/**
 * Personal goals: the model and the pure operations on a list of them.
 *
 * Nothing here touches the browser or the server. Goals live in one player's
 * browser (see `storage.ts`), so every function takes and returns plain data.
 * The array order is the display order; completed goals keep their place in it
 * and are only grouped when shown.
 */

export const MAX_GOALS = 50
export const MAX_TITLE_LENGTH = 80
export const MAX_UNIT_LENGTH = 24
export const MAX_NOTE_LENGTH = 500
export const MAX_NUMBER = 1_000_000_000_000
/** A goal due within this many days (inclusive of today) is "due soon". */
export const DUE_SOON_DAYS = 7

export interface Goal {
  id: string
  title: string
  /** Positive number to reach, or null for a goal without a measure. */
  target: number | null
  /** Label for target and current ("levels", "damage"); empty when unused. */
  unit: string
  /** Manually entered progress; null means nothing has been entered. */
  current: number | null
  /** Calendar date, `YYYY-MM-DD`, or null. */
  dueDate: string | null
  note: string
  done: boolean
  /** ISO timestamp. */
  createdAt: string
  /** ISO timestamp while `done`, otherwise null. */
  completedAt: string | null
}

/** What the edit form holds: every field is the text the player typed. */
export interface GoalDraft {
  title: string
  target: string
  unit: string
  current: string
  dueDate: string
  note: string
}

export type DraftField = keyof GoalDraft
export type DraftErrors = Partial<Record<DraftField, string>>

export const EMPTY_DRAFT: GoalDraft = {
  title: '',
  target: '',
  unit: '',
  current: '',
  dueDate: '',
  note: ''
}

export function draftFromGoal(goal: Goal): GoalDraft {
  return {
    title: goal.title,
    target: goal.target === null ? '' : String(goal.target),
    unit: goal.unit,
    current: goal.current === null ? '' : String(goal.current),
    dueDate: goal.dueDate ?? '',
    note: goal.note
  }
}

const DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/

export function isValidDateKey(value: string): boolean {
  const match = DATE_PATTERN.exec(value)
  if (!match) return false
  const [year, month, day] = [
    Number(match[1]),
    Number(match[2]),
    Number(match[3])
  ]
  if (year < 2000 || year > 2100) return false
  const date = new Date(Date.UTC(year, month - 1, day))
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  )
}

export function isValidNumber(value: unknown): value is number {
  return (
    typeof value === 'number' &&
    Number.isFinite(value) &&
    value >= 0 &&
    value <= MAX_NUMBER
  )
}

export function parseNumberText(
  text: string,
  label: string
): { value: number | null; error?: string } {
  const cleaned = text.trim().replace(/[,\s]/g, '')
  if (cleaned === '') return { value: null }
  if (!/^\d+(\.\d+)?$/.test(cleaned)) {
    return {
      value: null,
      error: `${label} must be a number, like 25 or 1,500.`
    }
  }
  const value = Number(cleaned)
  if (!isValidNumber(value)) {
    return {
      value: null,
      error: `${label} must be less than ${MAX_NUMBER.toLocaleString('en-US')}.`
    }
  }
  return { value }
}

export type ParsedDraft =
  | {
      ok: true
      fields: Pick<
        Goal,
        'title' | 'target' | 'unit' | 'current' | 'dueDate' | 'note'
      >
    }
  | { ok: false; errors: DraftErrors }

/** Validates form text and returns normalised goal fields, or per-field messages. */
export function parseDraft(draft: GoalDraft): ParsedDraft {
  const errors: DraftErrors = {}
  const title = draft.title.trim().replace(/\s+/g, ' ')
  const unit = draft.unit.trim().replace(/\s+/g, ' ')
  const note = draft.note.trim()

  if (title === '') errors.title = 'Give the goal a title.'
  else if (title.length > MAX_TITLE_LENGTH) {
    errors.title = `Keep the title to ${MAX_TITLE_LENGTH} characters or fewer.`
  }
  if (unit.length > MAX_UNIT_LENGTH) {
    errors.unit = `Keep the unit to ${MAX_UNIT_LENGTH} characters or fewer.`
  }
  if (note.length > MAX_NOTE_LENGTH) {
    errors.note = `Keep the note to ${MAX_NOTE_LENGTH} characters or fewer.`
  }

  const target = parseNumberText(draft.target, 'Target')
  if (target.error) errors.target = target.error
  else if (target.value !== null && target.value <= 0) {
    errors.target = 'Target must be greater than zero.'
  }
  const current = parseNumberText(draft.current, 'Current value')
  if (current.error) errors.current = current.error

  const dueDate = draft.dueDate.trim()
  if (dueDate !== '' && !isValidDateKey(dueDate)) {
    errors.dueDate = 'Pick a valid date.'
  }

  if (Object.keys(errors).length > 0) return { ok: false, errors }
  return {
    ok: true,
    fields: {
      title,
      target: target.value,
      // A unit with no number to attach it to would be an orphan label.
      unit: target.value === null && current.value === null ? '' : unit,
      current: current.value,
      dueDate: dueDate === '' ? null : dueDate,
      note
    }
  }
}

export type GoalListResult =
  { ok: true; goals: Goal[] } | { ok: false; message: string }

export interface GoalContext {
  now: Date
  newId: () => string
}

export function createGoalId(): string {
  const cryptoApi = globalThis.crypto
  if (cryptoApi && typeof cryptoApi.randomUUID === 'function') {
    return cryptoApi.randomUUID()
  }
  return `g-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`
}

export function addGoal(
  goals: readonly Goal[],
  fields: Extract<ParsedDraft, { ok: true }>['fields'],
  context: GoalContext
): GoalListResult {
  if (goals.length >= MAX_GOALS) {
    return {
      ok: false,
      message: `You can keep up to ${MAX_GOALS} goals. Delete or export some to add more.`
    }
  }
  const goal: Goal = {
    id: context.newId(),
    ...fields,
    done: false,
    createdAt: context.now.toISOString(),
    completedAt: null
  }
  return { ok: true, goals: [...goals, goal] }
}

export function updateGoal(
  goals: readonly Goal[],
  id: string,
  fields: Extract<ParsedDraft, { ok: true }>['fields']
): Goal[] {
  return goals.map((goal) => (goal.id === id ? { ...goal, ...fields } : goal))
}

export function setGoalDone(
  goals: readonly Goal[],
  id: string,
  done: boolean,
  now: Date
): Goal[] {
  return goals.map((goal) =>
    goal.id === id
      ? { ...goal, done, completedAt: done ? now.toISOString() : null }
      : goal
  )
}

export function deleteGoal(goals: readonly Goal[], id: string): Goal[] {
  return goals.filter((goal) => goal.id !== id)
}

export type MoveDirection = 'up' | 'down'

/**
 * Swaps a goal with its nearest neighbour of the same state, so "up" always
 * moves it past a visible neighbour in its own section. Returns the same
 * array when there is nowhere to go.
 */
export function moveGoal(
  goals: readonly Goal[],
  id: string,
  direction: MoveDirection
): Goal[] {
  const index = goals.findIndex((goal) => goal.id === id)
  const moving = goals[index]
  if (!moving) return [...goals]
  const step = direction === 'up' ? -1 : 1
  let swap = index + step
  let other = goals[swap]
  while (other && other.done !== moving.done) {
    swap += step
    other = goals[swap]
  }
  if (!other) return [...goals]
  const next = [...goals]
  next[index] = other
  next[swap] = moving
  return next
}

export function canMoveGoal(
  goals: readonly Goal[],
  id: string,
  direction: MoveDirection
): boolean {
  const index = goals.findIndex((goal) => goal.id === id)
  const moving = goals[index]
  if (!moving) return false
  const step = direction === 'up' ? -1 : 1
  for (let i = index + step; i >= 0 && i < goals.length; i += step) {
    if (goals[i]?.done === moving.done) return true
  }
  return false
}

export function splitGoals(goals: readonly Goal[]): {
  active: Goal[]
  completed: Goal[]
} {
  return {
    active: goals.filter((goal) => !goal.done),
    completed: goals.filter((goal) => goal.done)
  }
}

export interface GoalProgress {
  /** 0..100 when the goal has a target, otherwise null. */
  percent: number | null
  /** True when a target exists and current has reached it. */
  reached: boolean
  /** Whether the player has entered a current value. */
  tracked: boolean
}

export function goalProgress(goal: Goal): GoalProgress {
  if (goal.target === null || goal.target <= 0) {
    return { percent: null, reached: false, tracked: goal.current !== null }
  }
  const current = goal.current ?? 0
  const percent = Math.min(100, Math.max(0, (current / goal.target) * 100))
  return {
    percent,
    reached: current >= goal.target,
    tracked: goal.current !== null
  }
}

export type DueState = 'overdue' | 'today' | 'soon' | 'later'

export interface DueStatus {
  state: DueState
  /** Whole days from today to the due date; negative when overdue. */
  days: number
  label: string
}

/** The local calendar date as `YYYY-MM-DD`. */
export function localDateKey(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${date.getFullYear()}-${month}-${day}`
}

function dayNumber(key: string): number {
  const [year = 0, month = 1, day = 1] = key.split('-').map(Number)
  return Math.round(Date.UTC(year, month - 1, day) / 86_400_000)
}

/** Relative status of a due date against today's date key; null for a done goal or no date. */
export function dueStatus(goal: Goal, todayKey: string): DueStatus | null {
  if (goal.done || goal.dueDate === null || !isValidDateKey(goal.dueDate)) {
    return null
  }
  const days = dayNumber(goal.dueDate) - dayNumber(todayKey)
  if (days < 0) {
    const late = -days
    return {
      state: 'overdue',
      days,
      label: `Overdue by ${late} ${late === 1 ? 'day' : 'days'}`
    }
  }
  if (days === 0) return { state: 'today', days, label: 'Due today' }
  if (days === 1) return { state: 'soon', days, label: 'Due tomorrow' }
  if (days <= DUE_SOON_DAYS) {
    return { state: 'soon', days, label: `Due in ${days} days` }
  }
  return { state: 'later', days, label: `Due in ${days} days` }
}

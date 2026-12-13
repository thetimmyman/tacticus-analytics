import {
  DUE_SOON_DAYS,
  dueStatus,
  goalProgress,
  isValidNumber,
  localDateKey,
  parseNumberText,
  type Goal
} from '@/app/lib/goals/model'

export const formatAmount = new Intl.NumberFormat('en-US', {
  maximumSignificantDigits: 17
}).format
const dayName = new Intl.DateTimeFormat('en-US', { weekday: 'short' })
const dayLabel = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric'
})

export function dueDays(today: string, goals: Goal[]) {
  const start = new Date(today + 'T12:00:00')
  return Array.from({ length: DUE_SOON_DAYS + 1 }, (_, index) => {
    const next = new Date(start)
    next.setDate(start.getDate() + index)
    const date = localDateKey(next)
    return {
      date,
      day: index === 0 ? 'Today' : dayName.format(next),
      label: dayLabel.format(next),
      number: next.getDate(),
      count: goals.filter((g) => !g.done && g.dueDate === date).length
    }
  })
}

export type GoalOrder = 'manual' | 'due' | 'progress' | 'name'
export interface GoalView {
  query: string
  order: GoalOrder
  scope: string
}
export const allGoals: GoalView = { query: '', order: 'manual', scope: 'all' }

export function visibleGoals(rows: Goal[], view: GoalView, today: string) {
  const term = view.query.trim().toLowerCase()
  const found = rows.filter((g) => {
    if (
      term &&
      ![g.title, g.note, g.unit].some((s) => s.toLowerCase().includes(term))
    )
      return false
    if (view.scope === 'all') return true
    if (view.scope === 'completed') return g.done
    if (g.done) return false
    if (view.scope === 'active') return true
    const due = dueStatus(g, today)
    if (view.scope === 'overdue') return due?.state === 'overdue'
    if (view.scope === 'soon')
      return due?.state === 'soon' || due?.state === 'today'
    return g.dueDate === view.scope
  })
  switch (view.order) {
    case 'due':
      return found.sort((a, b) =>
        (a.dueDate ?? 'z').localeCompare(b.dueDate ?? 'z')
      )
    case 'progress':
      return found.sort(
        (a, b) =>
          (goalProgress(b).percent ?? -1) - (goalProgress(a).percent ?? -1)
      )
    case 'name':
      return found.sort((a, b) => a.title.localeCompare(b.title, 'en'))
    default:
      return found
  }
}

export function matchesGoal(a: Goal, b: Goal | undefined) {
  return Boolean(
    b && (Object.keys(a) as Array<keyof Goal>).every((key) => b[key] === a[key])
  )
}

export function displayPercent(goal: Goal) {
  const p = goalProgress(goal)
  if (p.percent === null) return null
  return p.reached ? 100 : Math.min(99, Math.round(p.percent))
}

export type ChangeMode = 'set' | 'add'

export function applyProgress(
  goal: Goal,
  mode: ChangeMode,
  text: string
): { current: number } | { error: string } {
  const parsed = parseNumberText(text, mode === 'add' ? 'Amount' : 'Total')
  if (parsed.error) return { error: parsed.error }
  if (parsed.value === null) return { error: 'Enter a value.' }
  if (mode === 'set') return { current: parsed.value }
  if (parsed.value === 0) return { error: 'Enter an amount greater than zero.' }
  const current = goal.current ?? 0
  // Round to the precision the player entered, e.g. 0.1 plus 0.2 is 0.3.
  const decimals = (value: number) =>
    formatAmount(value).split('.')[1]?.length ?? 0
  const places = Math.min(
    100,
    Math.max(decimals(current), decimals(parsed.value))
  )
  const result = Number((current + parsed.value).toFixed(places))
  if (!isValidNumber(result))
    return { error: 'This amount would exceed the maximum total.' }
  if (result <= current)
    return { error: 'This amount is too small to change the total.' }
  return { current: result }
}

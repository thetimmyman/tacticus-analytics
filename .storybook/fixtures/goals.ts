import { localDateKey, type Goal } from '@/app/lib/goals/model'
import { goalsStorageKey } from '@/app/lib/goals/storage'

function goal(id: string, overrides: Partial<Goal>): Goal {
  return {
    id,
    title: id,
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

function sampleGoals(): Goal[] {
  return [
    goal('unit-level', {
      title: 'Raise Sample Vanguard to level 40',
      target: 40,
      current: 12,
      unit: 'levels',
      dueDate: dates(5),
      note: 'Needs two more upgrade materials per level.'
    }),
    goal('raid-damage', {
      title:
        'Reach a season raid damage total with a deliberately long goal title that wraps',
      target: 2000000,
      current: 1400000,
      unit: 'damage',
      dueDate: dates(-2)
    }),
    goal('tokens', {
      title: 'Use all tokens daily for a week',
      target: 7,
      current: 7,
      unit: 'days',
      dueDate: dates(0)
    }),
    goal('free-text', {
      title: 'Learn the second boss rotation',
      note: 'Watch two replays and write down the opening order.'
    }),
    goal('finished', {
      title: 'Unlock the sample forge',
      done: true,
      completedAt: '2026-03-02T10:00:00.000Z'
    })
  ]
}

const id = 'example-goals-owner'
const dates = (offset: number) => {
  const date = new Date()
  date.setDate(date.getDate() + offset)
  return localDateKey(date)
}
function example(
  key: string,
  title: string,
  settings: Partial<Goal> = {}
): Goal {
  return goal(key, { title, ...settings })
}

export const goalOwner = id

export function seedGoals() {
  const key = goalsStorageKey(id)
  const previous = window.localStorage.getItem(key)
  const scene = new URLSearchParams(window.location.search)
    .get('id')
    ?.split('--')[1]
  let goals = [
    example('power', 'Grow roster power', {
      current: 864220,
      target: 1000000,
      dueDate: dates(2),
      unit: 'power',
      note: 'Prioritize the raid team.'
    }),
    example('tokens', 'Use every token for a week', {
      current: 5,
      target: 7,
      dueDate: dates(-1),
      unit: 'days'
    }),
    example('guide', 'Review the next raid plan', { dueDate: dates(0) }),
    example('season', 'Reach a season damage total', {
      current: 7499999,
      target: 7500000,
      dueDate: dates(0),
      unit: 'damage'
    }),
    example('level', 'Train the support team', {
      current: 42,
      target: 50,
      dueDate: dates(7),
      unit: 'levels'
    }),
    example('finish', 'Finish the campaign', {
      current: 25,
      target: 25,
      dueDate: dates(4),
      unit: 'levels'
    }),
    example('review', 'Revisit the first match', {
      done: true,
      completedAt: '2026-02-11T18:00:00.000Z'
    })
  ]
  if (scene === 'empty') goals = []
  if (scene === 'populated') goals = sampleGoals()
  if (scene === 'at-limit')
    goals = Array.from({ length: 50 }, (_, i) =>
      example('week-' + i, 'Season goal ' + String(i + 1), {
        dueDate: dates(i % 5),
        current: i * 20,
        target: 1000,
        unit: 'points'
      })
    )
  if (scene === 'long')
    goals = [
      example('long', 'LongGoal'.repeat(10), {
        note: 'Example '.repeat(60),
        unit: 'units'.repeat(4),
        current: 123456789.75,
        target: 999999999999.5,
        dueDate: dates(1)
      })
    ]
  if (scene === 'complete') goals = goals.filter((g) => g.done)
  if (scene === 'undated')
    goals = [
      example('one', 'Review this season'),
      example('two', 'Practice a new lineup', { current: 1, unit: 'attempt' })
    ]
  window.localStorage.setItem(
    key,
    scene === 'unreadable-data'
      ? '{unreadable'
      : JSON.stringify({ version: 1, goals })
  )
  return () => {
    if (previous === null) window.localStorage.removeItem(key)
    else window.localStorage.setItem(key, previous)
  }
}

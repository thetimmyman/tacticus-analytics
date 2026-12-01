import type { GoalDraft } from './model'
import { EMPTY_DRAFT } from './model'

export interface GoalTemplate {
  id: string
  label: string
  hint: string
  draft: GoalDraft
}

/** Starting points only; the player edits every field before saving. */
export const GOAL_TEMPLATES: readonly GoalTemplate[] = [
  {
    id: 'unit-level',
    label: 'Raise a unit to a target level',
    hint: 'Track one unit up to the level you want.',
    draft: {
      ...EMPTY_DRAFT,
      title: 'Raise a unit to a target level',
      target: '50',
      unit: 'levels',
      current: '0'
    }
  },
  {
    id: 'raid-damage',
    label: 'Reach a raid damage total this season',
    hint: 'Enter your running total as the season goes on.',
    draft: {
      ...EMPTY_DRAFT,
      title: 'Reach a raid damage total this season',
      target: '1000000',
      unit: 'damage',
      current: '0'
    }
  },
  {
    id: 'daily-tokens',
    label: 'Use all tokens daily for a week',
    hint: 'Count each day you spent every token.',
    draft: {
      ...EMPTY_DRAFT,
      title: 'Use all tokens daily for a week',
      target: '7',
      unit: 'days',
      current: '0'
    }
  }
]

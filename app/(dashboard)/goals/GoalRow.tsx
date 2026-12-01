'use client'

import {
  ArrowDown,
  ArrowUp,
  CalendarDays,
  CheckCircle2,
  Circle,
  Pencil,
  Trash2
} from 'lucide-react'
import { Chip } from '@tacticus/ui-kit'
import { formatNumber } from '@tacticus/app-core/formatters'
import { MetricBar } from '@/app/components/ui'
import {
  dueStatus,
  goalProgress,
  localDateKey,
  type DueStatus,
  type Goal
} from '@/app/lib/goals/model'

const iconButton =
  'inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-md text-secondary-wh40k transition-colors hover:text-primary-wh40k hover:inset-ring-1 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-(--accent) disabled:pointer-events-none disabled:opacity-35'

const MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec'
]

/** A date key as "Mon D, YYYY", built without locale APIs so server and client agree. */
function formatDateKey(key: string, withYear = true): string {
  const [year = 0, month = 1, day = 1] = key.split('-').map(Number)
  const text = `${MONTHS[month - 1] ?? ''} ${day}`
  return withYear ? `${text}, ${year}` : text
}

function DueChip({ due, dueDate }: { due: DueStatus; dueDate: string }) {
  const date = formatDateKey(dueDate)
  if (due.state === 'overdue') {
    return (
      <Chip tone="bad">
        {due.label} · {date}
      </Chip>
    )
  }
  if (due.state === 'today' || due.state === 'soon') {
    return (
      <Chip tone="warn">
        {due.label} · {date}
      </Chip>
    )
  }
  return (
    <Chip
      tone="neutral"
      icon={<CalendarDays className="h-3 w-3 shrink-0" aria-hidden="true" />}
    >
      {due.label} · {date}
    </Chip>
  )
}

export interface GoalRowProps {
  goal: Goal
  todayKey: string
  /** Reorder is offered for open goals only. */
  canMoveUp?: boolean
  canMoveDown?: boolean
  onToggleDone: (goal: Goal) => void
  onEdit: (goal: Goal) => void
  onDelete: (goal: Goal) => void
  onMove?: (goal: Goal, direction: 'up' | 'down') => void
}

function progressText(goal: Goal): string {
  const unit = goal.unit ? ` ${goal.unit}` : ''
  const current =
    goal.current === null ? 'Not entered' : formatNumber(goal.current)
  return `${current} / ${formatNumber(goal.target ?? 0)}${unit}`
}

export function GoalRow({
  goal,
  todayKey,
  canMoveUp = false,
  canMoveDown = false,
  onToggleDone,
  onEdit,
  onDelete,
  onMove
}: GoalRowProps) {
  const progress = goalProgress(goal)
  const due = dueStatus(goal, todayKey)
  const hasBar = progress.percent !== null

  const meta = (
    <>
      {(due && goal.dueDate) ||
      goal.done ||
      (!hasBar && goal.current !== null) ? (
        <span className="mt-1 flex flex-wrap items-center gap-1.5">
          {due && goal.dueDate && <DueChip due={due} dueDate={goal.dueDate} />}
          {goal.done && goal.completedAt && (
            <Chip tone="good">
              Completed{' '}
              {formatDateKey(localDateKey(new Date(goal.completedAt)), false)}
            </Chip>
          )}
          {!hasBar && goal.current !== null && (
            <Chip tone="neutral">
              {formatNumber(goal.current)}
              {goal.unit ? ` ${goal.unit}` : ''}
            </Chip>
          )}
        </span>
      ) : null}
      {goal.note && (
        <span className="mt-1 block whitespace-pre-line break-words text-micro text-secondary-wh40k sm:text-xs">
          {goal.note}
        </span>
      )}
    </>
  )

  return (
    <li
      data-goal-id={goal.id}
      className="grid grid-cols-[auto_minmax(0,1fr)] items-start gap-x-1 border-t border-(--card-border) px-1 py-1 first:border-t-0 sm:grid-cols-[auto_minmax(0,1fr)_auto] sm:px-2"
    >
      <button
        type="button"
        data-goal-toggle
        onClick={() => onToggleDone(goal)}
        aria-label={
          goal.done ? `Reopen goal: ${goal.title}` : `Mark done: ${goal.title}`
        }
        title={goal.done ? 'Reopen' : 'Mark done'}
        className={`${iconButton} ${goal.done ? 'text-(--success)' : ''}`}
      >
        {goal.done ? (
          <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
        ) : (
          <Circle className="h-5 w-5" aria-hidden="true" />
        )}
      </button>

      <div className="min-w-0 py-1.5">
        {hasBar ? (
          <MetricBar
            className="!px-1 !py-0"
            label={goal.title}
            meta={meta}
            value={progress.percent ?? 0}
            tone={progress.reached ? 'success' : 'accent'}
            stats={[
              {
                key: 'progress',
                label: progress.reached ? 'Reached' : 'Progress',
                value: progressText(goal)
              },
              {
                key: 'percent',
                label: 'Complete',
                value: `${Math.round(progress.percent ?? 0)}%`
              }
            ]}
          />
        ) : (
          <div className="px-1">
            <div
              className={`break-words text-xs font-semibold sm:text-sm ${
                goal.done
                  ? 'text-secondary-wh40k line-through decoration-1'
                  : 'text-primary-wh40k'
              }`}
            >
              {goal.title}
            </div>
            {meta}
          </div>
        )}
      </div>

      <div className="col-span-2 flex items-center justify-end sm:col-span-1">
        {onMove && (
          <>
            <button
              type="button"
              data-goal-move="up"
              className={iconButton}
              disabled={!canMoveUp}
              onClick={() => onMove(goal, 'up')}
              aria-label={`Move up: ${goal.title}`}
              title="Move up"
            >
              <ArrowUp className="h-4 w-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              data-goal-move="down"
              className={iconButton}
              disabled={!canMoveDown}
              onClick={() => onMove(goal, 'down')}
              aria-label={`Move down: ${goal.title}`}
              title="Move down"
            >
              <ArrowDown className="h-4 w-4" aria-hidden="true" />
            </button>
          </>
        )}
        <button
          type="button"
          className={iconButton}
          onClick={() => onEdit(goal)}
          aria-label={`Edit: ${goal.title}`}
          title="Edit"
        >
          <Pencil className="h-4 w-4" aria-hidden="true" />
        </button>
        <button
          type="button"
          className={iconButton}
          onClick={() => onDelete(goal)}
          aria-label={`Delete: ${goal.title}`}
          title="Delete"
        >
          <Trash2 className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
    </li>
  )
}

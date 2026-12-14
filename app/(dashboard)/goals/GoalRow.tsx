'use client'

import {
  ArrowDown,
  ArrowUp,
  CalendarDays,
  CheckCircle2,
  Circle,
  Pencil,
  Plus,
  Trash2
} from 'lucide-react'
import { Chip } from '@tacticus/ui-kit'
import { BarMeter } from '@/app/components/ui/BarMeter'
import { formatAmount, displayPercent } from './goal-view'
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
  onProgress: (goal: Goal) => void
  onMove?: (goal: Goal, direction: 'up' | 'down') => void
}

function progressText(goal: Goal): string {
  const unit = goal.unit ? ` ${goal.unit}` : ''
  const current =
    goal.current === null ? 'Not entered' : formatAmount(goal.current)
  return `${current} / ${formatAmount(goal.target ?? 0)}${unit}`
}

export function GoalRow({
  goal,
  todayKey,
  canMoveUp = false,
  canMoveDown = false,
  onToggleDone,
  onEdit,
  onDelete,
  onProgress,
  onMove
}: GoalRowProps) {
  const progress = goalProgress(goal)
  const due = dueStatus(goal, todayKey)
  const percent = displayPercent(goal)
  const hasBar = percent !== null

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
              {formatAmount(goal.current)}
              {goal.unit ? ` ${goal.unit}` : ''}
            </Chip>
          )}
        </span>
      ) : null}
      {goal.note && (
        <span className="mt-1 block whitespace-pre-line break-words text-sm wrap-anywhere text-secondary-wh40k">
          {goal.note}
        </span>
      )}
    </>
  )

  return (
    <li
      data-goal-id={goal.id}
      className="grid grid-cols-[auto_minmax(0,1fr)] scroll-mt-20 scroll-mb-36 items-start gap-x-1 border-t border-(--card-border) px-1 py-2 first:border-t-0 hover:bg-(--hover-bg)/45 lg:grid-cols-[auto_minmax(0,1fr)_auto] sm:gap-x-2 sm:px-2"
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

      <div className="min-w-0 py-2 pr-2">
        <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1.5">
          <h3
            className={`min-w-0 text-base leading-snug font-semibold wrap-anywhere ${goal.done ? 'text-secondary-wh40k line-through decoration-1' : 'text-primary-wh40k'}`}
          >
            {goal.title}
          </h3>
          {hasBar && (
            <div className="flex flex-wrap items-baseline gap-x-2 text-sm tabular-nums">
              <span className="wrap-anywhere text-secondary-wh40k">
                {progressText(goal)}
              </span>
              <strong className="text-primary-wh40k">
                {progress.reached
                  ? 'Reached'
                  : (percent === 0 && goal.current ? '<1' : percent) + '%'}
              </strong>
            </div>
          )}
        </div>
        {hasBar && (
          <BarMeter
            ariaLabel={goal.title + ' · ' + progressText(goal)}
            className="mt-2"
            size="sm"
            value={percent}
            tone={progress.reached ? 'success' : 'accent'}
            animate={false}
          />
        )}
        {meta}
      </div>
      <div className="col-span-2 flex flex-wrap items-center justify-end lg:col-span-1 lg:self-center">
        {!goal.done && (hasBar || goal.current !== null) && (
          <button
            type="button"
            aria-label={'Update progress for ' + goal.title}
            onClick={() => onProgress(goal)}
            aria-haspopup="dialog"
            className="mr-auto inline-flex min-h-11 items-center justify-center gap-1 rounded-lg border border-(--card-border) px-2 text-sm font-semibold text-primary-wh40k hover:bg-(--hover-bg) focus-visible:ring-2 focus-visible:ring-(--accent) lg:mr-2"
          >
            <Plus aria-hidden className="size-4" />
            Update
          </button>
        )}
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

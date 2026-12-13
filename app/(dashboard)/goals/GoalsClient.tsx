'use client'

import { useEffect, useRef, useState } from 'react'
import {
  ChevronDown,
  Download,
  HardDrive,
  Plus,
  Target,
  Upload
} from 'lucide-react'
import {
  Button,
  Chip,
  EmptyState,
  PageHeader,
  Panel,
  Skeleton
} from '@tacticus/ui-kit'
import { ConfirmDialog, InlineAlert } from '@/app/components/ui'
import { MobileActionBar } from '@/app/components/ui/MobileActionBar'
import {
  EMPTY_DRAFT,
  MAX_GOALS,
  addGoal,
  canMoveGoal,
  createGoalId,
  deleteGoal,
  draftFromGoal,
  dueStatus,
  moveGoal,
  setGoalDone,
  splitGoals,
  updateGoal,
  type Goal,
  type GoalDraft
} from '@/app/lib/goals/model'
import { GOAL_TEMPLATES } from '@/app/lib/goals/templates'
import { GoalProgressDialog } from './GoalProgressDialog'
import { GoalCalendar, useToday } from './GoalCalendar'
import { useGoalTransfer } from './useGoalTransfer'
import { allGoals, visibleGoals, matchesGoal } from './goal-view'
import { GoalForm } from './GoalForm'
import { GoalRow } from './GoalRow'
import { useGoals } from './useGoals'

type FormState =
  | { mode: 'add'; draft: GoalDraft }
  | { mode: 'edit'; initial: Goal; draft: GoalDraft }

const plural = (count: number, word: string) =>
  `${count} ${word}${count === 1 ? '' : 's'}`

export default function GoalsClient({ userId }: { userId: string }) {
  return <GoalWorkspace key={userId} userId={userId} />
}
function GoalWorkspace({ userId }: { userId: string }) {
  const store = useGoals(userId)
  const { loaded, goals, load, saveProblem, commit, latest, reload } = store
  const [view, setView] = useState(allGoals)
  const [progress, setProgress] = useState<Goal | null>(null)
  const [reloadRequested, setReloadRequested] = useState(false)
  const [form, setForm] = useState<FormState | null>(null)
  const [pendingDelete, setPendingDelete] = useState<Goal | null>(null)
  const [notice, setNotice] = useState('')
  const {
    fileInput,
    importFile,
    exportGoals,
    reading,
    importError,
    setImportError
  } = useGoalTransfer(store, setNotice)
  const current = (goal: Goal) =>
    matchesGoal(
      goal,
      goals.find((row) => row.id === goal.id)
    )
  const editChanged = form?.mode === 'edit' && !current(form.initial)
  const removedOrChanged = pendingDelete && !current(pendingDelete)
  const listRegion = useRef<HTMLDivElement>(null)
  const focusAfter = useRef<(() => HTMLElement | null) | null>(null)

  // After a change moves a row, put focus back where the player was working.
  useEffect(() => {
    const find = focusAfter.current
    if (!find) return
    focusAfter.current = null
    const target = find() ?? listRegion.current
    target?.focus()
  }, [goals])

  const atLimit = goals.length >= MAX_GOALS
  const todayKey = useToday()
  const filtered = visibleGoals(goals, view, todayKey)
  const { active, completed } = splitGoals(filtered)
  const manual =
    view.order === 'manual' &&
    !view.query.trim() &&
    (view.scope === 'all' || view.scope === 'active')
  const overdue = active.filter(
    (goal) => dueStatus(goal, todayKey)?.state === 'overdue'
  ).length

  const rowElement = (id: string, selector: string) => () =>
    listRegion.current?.querySelector<HTMLElement>(
      `[data-goal-id="${id}"] ${selector}`
    ) ?? null

  const openAdd = (draft: GoalDraft = EMPTY_DRAFT) =>
    setForm({ mode: 'add', draft })

  function apply(next: Goal[], message: string) {
    setNotice(
      commit(next)
        ? message
        : 'Changes are in this tab only. Export to keep them.'
    )
  }
  function saveProgress(amount: number) {
    if (!progress || !current(progress)) return
    apply(
      goals.map((g) => (g.id === progress.id ? { ...g, current: amount } : g)),
      'Progress updated.'
    )
    setProgress(null)
  }
  const save = (fields: Parameters<typeof addGoal>[1]): string | null => {
    if (form?.mode === 'edit' && !editChanged) {
      apply(updateGoal(goals, form.initial.id, fields), 'Goal saved.')
    } else {
      const result = addGoal(goals, fields, {
        now: new Date(),
        newId: createGoalId
      })
      if (!result.ok) return result.message
      setView(allGoals)
      const added = result.goals.at(-1)
      if (added) focusAfter.current = rowElement(added.id, '[data-goal-toggle]')
      apply(result.goals, 'Goal added.')
    }
    setForm(null)
    return null
  }

  const toggleDone = (goal: Goal) => {
    apply(
      setGoalDone(goals, goal.id, !goal.done, new Date()),
      goal.done ? 'Goal reopened.' : 'Goal marked done.'
    )
    focusAfter.current = rowElement(goal.id, '[data-goal-toggle]')
  }

  const move = (goal: Goal, direction: 'up' | 'down') => {
    const next = moveGoal(goals, goal.id, direction)
    const position =
      splitGoals(next).active.findIndex((g) => g.id === goal.id) + 1
    apply(next, `Moved to position ${position} of ${active.length}.`)
    // Keep the same arrow focused, or its twin once the row reaches an end.
    focusAfter.current = () =>
      rowElement(goal.id, `[data-goal-move="${direction}"]:not(:disabled)`)() ??
      rowElement(
        goal.id,
        `[data-goal-move="${direction === 'up' ? 'down' : 'up'}"]:not(:disabled)`
      )()
  }

  const confirmDelete = () => {
    if (!pendingDelete) return
    if (!removedOrChanged)
      apply(deleteGoal(goals, pendingDelete.id), 'Goal deleted.')
    setPendingDelete(null)
    focusAfter.current = () => listRegion.current
  }

  function renderGoal(goal: Goal) {
    return (
      <GoalRow
        key={goal.id}
        goal={goal}
        todayKey={todayKey}
        onToggleDone={toggleDone}
        canMoveUp={canMoveGoal(goals, goal.id, 'up')}
        canMoveDown={canMoveGoal(goals, goal.id, 'down')}
        onMove={!goal.done && manual ? move : undefined}
        onProgress={setProgress}
        onEdit={(initial) =>
          setForm({ mode: 'edit', initial, draft: draftFromGoal(initial) })
        }
        onDelete={setPendingDelete}
      />
    )
  }
  const templates = (
    <ul className="mt-2 grid gap-2 sm:grid-cols-3">
      {GOAL_TEMPLATES.map((template) => (
        <li key={template.id}>
          <button
            type="button"
            disabled={atLimit}
            onClick={() => openAdd(template.draft)}
            className="flex h-full min-h-11 w-full flex-col items-start gap-0.5 rounded-lg border border-(--card-border) bg-(--bg-secondary) p-3 text-left hover:inset-ring-2 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-(--accent)"
          >
            <span className="text-sm font-semibold text-primary-wh40k">
              {template.label}
            </span>
            <span className="text-xs text-secondary-wh40k">
              {template.hint}
            </span>
          </button>
        </li>
      ))}
    </ul>
  )

  const addButton = (
    <Button
      onClick={() => openAdd()}
      disabled={atLimit || !loaded}
      className="min-h-11 w-full lg:w-auto"
    >
      <Plus className="mr-1.5 h-4 w-4" aria-hidden="true" />
      Add goal
    </Button>
  )

  const header = (
    <PageHeader
      title="Goals"
      meta={
        <Chip
          tone="neutral"
          icon={<HardDrive className="h-3 w-3 shrink-0" aria-hidden="true" />}
        >
          {saveProblem || load.status === 'unavailable'
            ? 'This tab only'
            : 'Saved on this device'}
        </Chip>
      }
      description="Personal targets for this account. Goals stay in this browser."
      actions={
        <>
          <Button
            variant="outline"
            onClick={exportGoals}
            disabled={goals.length === 0}
            className="min-h-11"
          >
            <Download className="mr-1.5 h-4 w-4" aria-hidden="true" />
            Export
          </Button>
          <Button
            variant="outline"
            disabled={!loaded || reading}
            onClick={() => fileInput.current?.click()}
            className="min-h-11"
          >
            <Upload className="mr-1.5 h-4 w-4" aria-hidden="true" />
            {reading ? 'Reading…' : 'Import'}
          </Button>
          <span className="hidden lg:contents">{addButton}</span>
        </>
      }
    />
  )

  if (!loaded) {
    return (
      <div className="kit-stack mx-auto max-w-6xl">
        {header}
        <div
          role="status"
          aria-label="Loading your goals"
          className="space-y-2"
        >
          <Skeleton className="h-16 w-full rounded-lg" />
          <Skeleton className="h-16 w-full rounded-lg" />
        </div>
      </div>
    )
  }

  const storageNotice =
    load.status === 'unavailable' || saveProblem === 'unavailable'
      ? {
          title: 'This browser is blocking storage',
          body: 'Goals you add stay only until you leave this page. Allow site storage for this site to keep them.'
        }
      : saveProblem === 'full'
        ? {
            title: 'Your browser storage is full',
            body: 'The latest change could not be saved. Export your goals, then free some space.'
          }
        : null

  return (
    <div className="kit-stack mx-auto max-w-6xl max-lg:[&_:is(button,input,select,summary)]:scroll-mb-16">
      {header}

      <input
        ref={fileInput}
        type="file"
        accept="application/json,.json"
        className="hidden"
        tabIndex={-1}
        aria-label="Choose a goals file to import"
        onChange={(event) => {
          void importFile(event.target.files?.[0])
          event.target.value = ''
        }}
      />

      <div role="status" aria-live="polite" className="sr-only">
        {notice}
      </div>

      {saveProblem === 'changed' && (
        <InlineAlert
          tone="warning"
          role="alert"
          title="Saved goals changed in another tab"
          action={
            <Button
              type="button"
              variant="outline"
              className="min-h-11"
              onClick={() => setReloadRequested(true)}
            >
              Load saved list
            </Button>
          }
        >
          Your changes are still here. Export them before loading the other
          list.
        </InlineAlert>
      )}
      {storageNotice && (
        <InlineAlert
          tone="warning"
          role="alert"
          title={storageNotice.title}
          action={
            <Button
              type="button"
              className="min-h-11"
              variant="outline"
              onClick={() => {
                if (saveProblem) apply(latest(), 'Goals saved.')
                else reload()
              }}
            >
              Try again
            </Button>
          }
        >
          {storageNotice.body}
        </InlineAlert>
      )}
      {load.status === 'corrupt' && (
        <InlineAlert
          tone="warning"
          role="alert"
          title="Saved goals could not be read"
        >
          The data saved on this device was unreadable, so you are starting with
          an empty list. Export your new goals to keep a backup.
        </InlineAlert>
      )}
      {load.status === 'partial' && (
        <InlineAlert
          tone="warning"
          role="alert"
          title="Some goals could not be read"
        >
          {plural(load.dropped, 'saved goal')} could not be read and{' '}
          {load.dropped === 1 ? 'was' : 'were'} left out.
        </InlineAlert>
      )}
      {importError && (
        <InlineAlert
          tone="danger"
          role="alert"
          title="Import failed"
          action={
            <Button
              variant="outline"
              size="sm"
              className="min-h-11"
              onClick={() => setImportError(null)}
            >
              Dismiss
            </Button>
          }
        >
          {importError} Nothing was changed.
        </InlineAlert>
      )}
      {atLimit && (
        <InlineAlert
          tone="info"
          title={`You have ${MAX_GOALS} goals, the maximum`}
        >
          Export your list, then delete a goal to make space.
        </InlineAlert>
      )}

      {goals.length > 0 && (
        <GoalCalendar
          goals={goals}
          today={todayKey}
          view={view}
          matched={filtered.length}
          change={setView}
        />
      )}
      <div
        ref={listRegion}
        tabIndex={-1}
        className="kit-stack scroll-mt-20 outline-hidden"
      >
        {!goals.length ? (
          <Panel aria-label="No goals yet">
            <EmptyState icon={Target} size="sm" title="Set your first goal">
              Start with a title or choose a template. Add a target and a date
              when you’re ready.
            </EmptyState>
            {templates}
          </Panel>
        ) : !filtered.length ? (
          <Panel>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm">
                {view.scope === 'active' && !view.query.trim()
                  ? 'Everything is done.'
                  : 'No goals match these filters.'}
              </p>
              <Button
                variant="outline"
                className="min-h-11"
                onClick={() => setView(allGoals)}
              >
                Show all goals
              </Button>
            </div>
          </Panel>
        ) : (
          <>
            {active.length > 0 ? (
              <Panel
                title="Active"
                headingLevel={2}
                flush
                meta={
                  <>
                    {plural(active.length, 'goal')}
                    {overdue > 0 ? ', ' + overdue + ' overdue' : ''}
                  </>
                }
              >
                <ul>{active.map(renderGoal)}</ul>
              </Panel>
            ) : (
              view.scope === 'all' &&
              !view.query.trim() && (
                <Panel>
                  <EmptyState size="sm" title="Everything is done">
                    Choose a new goal or review what you’ve completed.
                  </EmptyState>
                </Panel>
              )
            )}
            {completed.length > 0 && (
              <Panel
                title="Completed"
                headingLevel={2}
                flush
                meta={plural(completed.length, 'goal')}
              >
                <ul>{completed.map(renderGoal)}</ul>
              </Panel>
            )}
          </>
        )}
        {goals.length > 0 && !atLimit && (
          <details className="group">
            <summary className="inline-flex min-h-11 cursor-pointer list-none items-center gap-2 rounded-lg px-2 text-sm font-semibold text-primary-wh40k hover:bg-(--hover-bg)">
              <Target aria-hidden className="size-4" />
              Goal templates
              <ChevronDown
                aria-hidden
                className="size-4 group-open:rotate-180"
              />
            </summary>
            {templates}
          </details>
        )}
      </div>

      <MobileActionBar
        className="-mx-3! mb-0! bg-(--dropdown-bg-solid)! sm:-mx-4! lg:hidden"
        label="Goal actions"
        actions={<div className="flex w-full">{addButton}</div>}
      />
      {form && (
        <GoalForm
          mode={form.mode}
          initial={form.draft}
          onSave={save}
          changed={editChanged}
          onCancel={() => setForm(null)}
        />
      )}
      {progress && (
        <GoalProgressDialog
          goal={progress}
          changed={!current(progress)}
          onSave={saveProgress}
          onCancel={() => setProgress(null)}
        />
      )}
      <ConfirmDialog
        open={pendingDelete !== null}
        tone="danger"
        title={removedOrChanged ? 'Goal changed' : 'Delete this goal?'}
        description={
          removedOrChanged ? (
            'This goal changed in another tab. Close this dialog to see the latest list.'
          ) : pendingDelete ? (
            <>
              <strong className="wrap-anywhere">{pendingDelete.title}</strong>{' '}
              will be removed from this device. Export first if you might want
              it back.
            </>
          ) : undefined
        }
        confirmLabel={removedOrChanged ? 'Close' : 'Delete goal'}
        onCancel={() => setPendingDelete(null)}
        onConfirm={confirmDelete}
      />
      <ConfirmDialog
        open={reloadRequested}
        tone="warning"
        title="Replace this tab’s list?"
        description="This loads the goals saved in the other tab. Unsaved changes here will be lost. Cancel and export first to keep a copy."
        confirmLabel="Load saved list"
        onCancel={() => setReloadRequested(false)}
        onConfirm={() => {
          reload()
          setReloadRequested(false)
          setView(allGoals)
        }}
      />
    </div>
  )
}

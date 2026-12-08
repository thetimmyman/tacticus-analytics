'use client'

import { useEffect, useRef, useState } from 'react'
import { Download, HardDrive, Plus, Target, Upload } from 'lucide-react'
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
  localDateKey,
  moveGoal,
  setGoalDone,
  splitGoals,
  updateGoal,
  type Goal,
  type GoalDraft
} from '@/app/lib/goals/model'
import { GOAL_TEMPLATES } from '@/app/lib/goals/templates'
import {
  MAX_IMPORT_CHARS,
  exportFileName,
  exportGoalsJson,
  mergeImportedGoals,
  parseGoalsImport
} from '@/app/lib/goals/transfer'
import { GoalForm } from './GoalForm'
import { GoalRow } from './GoalRow'
import { useGoals } from './useGoals'

type FormState =
  | { mode: 'add'; draft: GoalDraft }
  | { mode: 'edit'; id: string; draft: GoalDraft }

const plural = (count: number, word: string) =>
  `${count} ${word}${count === 1 ? '' : 's'}`

export default function GoalsClient({ userId }: { userId: string }) {
  const { loaded, goals, load, saveProblem, commit } = useGoals(userId)
  const [form, setForm] = useState<FormState | null>(null)
  const [pendingDelete, setPendingDelete] = useState<Goal | null>(null)
  const [notice, setNotice] = useState('')
  const [importError, setImportError] = useState<string | null>(null)
  const fileInput = useRef<HTMLInputElement>(null)
  const listRegion = useRef<HTMLDivElement>(null)
  const focusAfter = useRef<(() => HTMLElement | null) | null>(null)

  // After a change moves a row, put focus back where the player was working.
  useEffect(() => {
    const find = focusAfter.current
    if (!find) return
    focusAfter.current = null
    find()?.focus()
  }, [goals])

  const atLimit = goals.length >= MAX_GOALS
  const { active, completed } = splitGoals(goals)
  const todayKey = localDateKey(new Date())
  const overdue = active.filter(
    (goal) => dueStatus(goal, todayKey)?.state === 'overdue'
  ).length

  const rowElement = (id: string, selector: string) => () =>
    document.querySelector<HTMLElement>(`[data-goal-id="${id}"] ${selector}`)

  const openAdd = (draft: GoalDraft = EMPTY_DRAFT) =>
    setForm({ mode: 'add', draft })

  const save = (fields: Parameters<typeof addGoal>[1]): string | null => {
    if (form?.mode === 'edit') {
      commit(updateGoal(goals, form.id, fields))
      setNotice('Goal saved.')
    } else {
      const result = addGoal(goals, fields, {
        now: new Date(),
        newId: createGoalId
      })
      if (!result.ok) return result.message
      commit(result.goals)
      setNotice('Goal added.')
    }
    setForm(null)
    return null
  }

  const toggleDone = (goal: Goal) => {
    commit(setGoalDone(goals, goal.id, !goal.done, new Date()))
    setNotice(goal.done ? 'Goal reopened.' : 'Goal marked done.')
    focusAfter.current = rowElement(goal.id, '[data-goal-toggle]')
  }

  const move = (goal: Goal, direction: 'up' | 'down') => {
    const next = moveGoal(goals, goal.id, direction)
    commit(next)
    const position =
      splitGoals(next).active.findIndex((g) => g.id === goal.id) + 1
    setNotice(`Moved to position ${position} of ${active.length}.`)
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
    commit(deleteGoal(goals, pendingDelete.id))
    setNotice('Goal deleted.')
    setPendingDelete(null)
    focusAfter.current = () => listRegion.current
  }

  const exportGoals = () => {
    const now = new Date()
    const blob = new Blob([exportGoalsJson(goals, now)], {
      type: 'application/json'
    })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = exportFileName(now)
    document.body.appendChild(link)
    link.click()
    link.remove()
    URL.revokeObjectURL(url)
    setNotice(`Exported ${plural(goals.length, 'goal')}.`)
  }

  const importFile = async (file: File | undefined) => {
    if (!file) return
    setImportError(null)
    if (file.size > MAX_IMPORT_CHARS * 4) {
      setImportError('This file is too large to be a goals export.')
      return
    }
    let text: string
    try {
      text = await file.text()
    } catch {
      setImportError('This file could not be read.')
      return
    }
    const parsed = parseGoalsImport(text)
    if (!parsed.ok) {
      setImportError(parsed.message)
      return
    }
    const merged = mergeImportedGoals(goals, parsed.goals)
    if (!merged.ok) {
      setImportError(merged.message)
      return
    }
    commit(merged.goals)
    setNotice(
      merged.skipped > 0
        ? `Imported ${plural(merged.added, 'goal')}; ${merged.skipped} already here.`
        : `Imported ${plural(merged.added, 'goal')}.`
    )
  }

  const addButton = (
    <Button
      onClick={() => openAdd()}
      disabled={atLimit}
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
          Saved on this device
        </Chip>
      }
      description="A short list of your own goals for the game. They stay in this browser for this account; nothing is sent to the server."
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
            onClick={() => fileInput.current?.click()}
            className="min-h-11"
          >
            <Upload className="mr-1.5 h-4 w-4" aria-hidden="true" />
            Import
          </Button>
          <span className="hidden lg:contents">{addButton}</span>
        </>
      }
    />
  )

  if (!loaded) {
    return (
      <div className="kit-stack mx-auto max-w-5xl">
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
    <div className="kit-stack mx-auto max-w-5xl">
      {header}

      <input
        ref={fileInput}
        type="file"
        accept="application/json,.json"
        className="sr-only"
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

      {storageNotice && (
        <InlineAlert tone="warning" role="alert" title={storageNotice.title}>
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
          an empty list. The old data was kept aside and will not be shown
          again.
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
          Delete or complete and delete a goal to add another.
        </InlineAlert>
      )}

      <div ref={listRegion} tabIndex={-1} className="kit-stack outline-hidden">
        {goals.length === 0 ? (
          <Panel aria-label="No goals yet">
            <EmptyState icon={Target} size="sm" title="Set your first goal">
              Goals keep what you are working towards in one place, for example
              a unit level, a season damage total or a daily habit. Add a target
              to see a progress bar, and a due date to see what is coming up.
            </EmptyState>
            <ul className="mt-2 grid gap-2 sm:grid-cols-3">
              {GOAL_TEMPLATES.map((template) => (
                <li key={template.id}>
                  <button
                    type="button"
                    onClick={() => openAdd(template.draft)}
                    className="flex min-h-11 w-full flex-col items-start gap-0.5 rounded-lg border border-(--card-border) bg-(--bg-secondary) p-3 text-left hover:inset-ring-2 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-(--accent)"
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
            <p className="mt-3 text-center text-xs text-secondary-wh40k">
              Or write your own with Add goal. Already have an export from
              another device? Use Import.
            </p>
          </Panel>
        ) : (
          <>
            <Panel
              title="Active"
              headingLevel={2}
              flush
              meta={
                <>
                  {plural(active.length, 'goal')}
                  {overdue > 0 ? `, ${overdue} overdue` : ''}
                </>
              }
            >
              {active.length === 0 ? (
                <EmptyState size="sm" title="Everything is done">
                  Add another goal, or look back at what you completed below.
                </EmptyState>
              ) : (
                <ul>
                  {active.map((goal) => (
                    <GoalRow
                      key={goal.id}
                      goal={goal}
                      todayKey={todayKey}
                      canMoveUp={canMoveGoal(goals, goal.id, 'up')}
                      canMoveDown={canMoveGoal(goals, goal.id, 'down')}
                      onToggleDone={toggleDone}
                      onMove={move}
                      onEdit={(target) =>
                        setForm({
                          mode: 'edit',
                          id: target.id,
                          draft: draftFromGoal(target)
                        })
                      }
                      onDelete={setPendingDelete}
                    />
                  ))}
                </ul>
              )}
            </Panel>
            {completed.length > 0 && (
              <Panel
                title="Completed"
                headingLevel={2}
                flush
                meta={plural(completed.length, 'goal')}
              >
                <ul>
                  {completed.map((goal) => (
                    <GoalRow
                      key={goal.id}
                      goal={goal}
                      todayKey={todayKey}
                      onToggleDone={toggleDone}
                      onEdit={(target) =>
                        setForm({
                          mode: 'edit',
                          id: target.id,
                          draft: draftFromGoal(target)
                        })
                      }
                      onDelete={setPendingDelete}
                    />
                  ))}
                </ul>
              </Panel>
            )}
          </>
        )}
      </div>

      <MobileActionBar
        className="bg-(--dropdown-bg-solid)! lg:hidden"
        label="Goal actions"
        actions={<div className="flex w-full">{addButton}</div>}
      />

      {form && (
        <GoalForm
          mode={form.mode}
          initial={form.draft}
          onSave={save}
          onCancel={() => setForm(null)}
        />
      )}

      <ConfirmDialog
        open={pendingDelete !== null}
        tone="danger"
        title="Delete this goal?"
        description={
          pendingDelete ? (
            <>
              <strong className="break-words">{pendingDelete.title}</strong>{' '}
              will be removed from this device. Export first if you might want
              it back.
            </>
          ) : undefined
        }
        confirmLabel="Delete goal"
        onCancel={() => setPendingDelete(null)}
        onConfirm={confirmDelete}
      />
    </div>
  )
}

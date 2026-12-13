import { useId, useRef, useState, type FormEvent } from 'react'
import { Button, Input, SegmentedToggle } from '@tacticus/ui-kit'
import { ModalShell } from '@/app/components/ui/ModalShell'
import { BarMeter } from '@/app/components/ui/BarMeter'
import type { Goal } from '@/app/lib/goals/model'
import {
  applyProgress,
  displayPercent,
  formatAmount,
  type ChangeMode
} from './goal-view'

export function GoalProgressDialog({
  goal,
  changed,
  onSave,
  onCancel
}: {
  goal: Goal
  changed: boolean
  onSave: (next: number) => void
  onCancel: () => void
}) {
  const id = useId()
  const input = useRef<HTMLInputElement>(null)
  const [mode, setMode] = useState<ChangeMode>('set')
  const [amount, setAmount] = useState('')
  const [total, setTotal] = useState(
    goal.current === null ? '' : formatAmount(goal.current)
  )
  const [attempted, setAttempted] = useState(false)
  const adding = mode === 'add'
  const text = adding ? amount : total
  const parsed = applyProgress(goal, mode, text)
  const error = attempted && 'error' in parsed ? parsed.error : null
  const current = 'current' in parsed ? parsed.current : goal.current
  const percent = displayPercent({ ...goal, current })
  const unit = goal.unit ? ' ' + goal.unit : ''
  const different = current !== goal.current
  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (changed) return
    setAttempted(true)
    if ('error' in parsed) {
      input.current?.focus()
      return
    }
    if (different) onSave(parsed.current)
    else onCancel()
  }
  return (
    <ModalShell
      titleId={id}
      onClose={onCancel}
      showCloseButton={false}
      closeOnBackdropClick={false}
      size="sm"
    >
      <form onSubmit={submit} className="space-y-3">
        <div>
          <h2 id={id} className="text-lg font-bold">
            Update progress
          </h2>
          <p className="text-sm wrap-anywhere text-secondary-wh40k">
            {goal.title}
          </p>
        </div>
        <SegmentedToggle<ChangeMode>
          className="w-full [&_button]:min-h-11"
          label="Progress entry"
          value={mode}
          onChange={(next) => {
            setMode(next)
            setAttempted(false)
          }}
          options={[
            { value: 'set', label: 'Set total' },
            { value: 'add', label: 'Add amount' }
          ]}
        />
        <div className="space-y-1">
          <label className="block text-sm" htmlFor={id + '-value'}>
            {adding ? 'Amount to add' : 'New total'}
          </label>
          <Input
            ref={input}
            id={id + '-value'}
            value={text}
            onChange={(e) => {
              ;(adding ? setAmount : setTotal)(e.target.value)
            }}
            onFocus={(e) => e.target.select()}
            inputMode="decimal"
            autoComplete="off"
            placeholder={adding ? 'Enter an amount' : 'Enter a total'}
            aria-invalid={Boolean(error)}
            aria-describedby={error ? id + '-error' : id + '-current'}
            className="min-h-11 text-base"
          />
          {error && (
            <p
              role="alert"
              id={id + '-error'}
              className="text-sm text-(--danger)"
            >
              {error}
            </p>
          )}
        </div>
        <div className="space-y-2 rounded-xl border border-(--card-border) bg-(--bg-secondary) p-3 text-sm wrap-anywhere tabular-nums">
          <p id={id + '-current'} className="text-secondary-wh40k">
            Current value ·{' '}
            {goal.current === null
              ? 'Not entered'
              : formatAmount(goal.current) + unit}
          </p>
          <div aria-live="polite" aria-atomic="true">
            <strong className="text-lg">
              {current === null ? '—' : formatAmount(current)}
              {goal.target !== null ? ' / ' + formatAmount(goal.target) : ''}
              {unit}
            </strong>
            {percent !== null && (
              <BarMeter
                ariaLabel="Proposed progress"
                value={percent}
                tone={percent === 100 ? 'success' : 'accent'}
                className="my-1.5"
                animate={false}
                size="sm"
              />
            )}
            {current !== null && goal.target !== null && (
              <p>
                {current >= goal.target
                  ? 'Target reached. Mark the goal done when you’re ready.'
                  : formatAmount(
                      Number((goal.target - current).toPrecision(14))
                    ) +
                    unit +
                    ' left'}
              </p>
            )}
          </div>
        </div>
        {changed && (
          <p role="alert" className="text-sm text-(--danger)">
            This goal changed in another tab. Close this form to review the
            latest version.
          </p>
        )}
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            variant="outline"
            className="min-h-11 grow"
            onClick={onCancel}
          >
            Cancel
          </Button>
          <Button type="submit" className="min-h-11 grow" disabled={changed}>
            Save progress
          </Button>
        </div>
      </form>
    </ModalShell>
  )
}

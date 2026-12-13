'use client'

import { useId, useRef, useEffect, useState, type FormEvent } from 'react'
import { Button, Input, Textarea } from '@tacticus/ui-kit'
import {
  MAX_NOTE_LENGTH,
  parseDraft,
  type DraftErrors,
  type DraftField,
  type GoalDraft
} from '@/app/lib/goals/model'
import { ModalShell } from '@/app/components/ui/ModalShell'

type Fields = Extract<ReturnType<typeof parseDraft>, { ok: true }>['fields']

interface GoalFormProps {
  mode: 'add' | 'edit'
  initial: GoalDraft
  /** Return a message to keep the form open and show it, or null when saved. */
  onSave: (fields: Fields) => string | null
  onCancel: () => void
  changed?: boolean
  hint?: string
}

function Field({
  id,
  label,
  hint,
  error,
  children
}: {
  id: string
  label: string
  hint?: string
  error?: string
  children: React.ReactNode
}) {
  return (
    <div className="min-w-0 space-y-1">
      <label
        htmlFor={id}
        className="block text-xs font-medium text-primary-wh40k sm:text-sm"
      >
        {label}
      </label>
      {children}
      {error ? (
        <p
          id={`${id}-error`}
          role="alert"
          className="flex items-start gap-1 text-xs font-medium text-(--danger)"
        >
          <span aria-hidden="true">!</span>
          {error}
        </p>
      ) : (
        hint && (
          <p id={`${id}-hint`} className="text-xs text-secondary-wh40k">
            {hint}
          </p>
        )
      )}
    </div>
  )
}

export function GoalForm({
  mode,
  initial,
  onSave,
  onCancel,
  changed = false,
  hint
}: GoalFormProps) {
  const base = useId()
  const [draft, setDraft] = useState(initial)
  const [errors, setErrors] = useState<DraftErrors>({})
  const [formError, setFormError] = useState<string | null>(null)
  const formRef = useRef<HTMLFormElement>(null)
  useEffect(() => {
    if (Object.keys(errors).length > 0)
      formRef.current
        ?.querySelector<HTMLElement>('[aria-invalid="true"]')
        ?.focus()
  }, [errors])
  const titleId = `${base}-heading`

  const set = (field: DraftField) => (value: string) =>
    setDraft((previous) => ({ ...previous, [field]: value }))

  const props = (field: DraftField, hint = false) => {
    const id = `${base}-${field}`
    return {
      id,
      value: draft[field],
      'aria-invalid': errors[field] ? (true as const) : undefined,
      'aria-describedby': errors[field]
        ? `${id}-error`
        : hint
          ? `${id}-hint`
          : undefined,
      onChange: (
        event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>
      ) => set(field)(event.target.value)
    }
  }

  const submit = (event: FormEvent) => {
    event.preventDefault()
    const parsed = parseDraft(draft)
    if (!parsed.ok) {
      setErrors(parsed.errors)
      setFormError(null)
      return
    }
    setErrors({})
    setFormError(onSave(parsed.fields))
  }

  const inputClass = 'min-h-11 text-base sm:text-sm'
  return (
    <ModalShell
      size="md"
      titleId={titleId}
      onClose={onCancel}
      closeOnBackdropClick={false}
      showCloseButton={false}
      contentClassName="p-4 sm:p-6"
    >
      <form ref={formRef} onSubmit={submit} noValidate className="space-y-3">
        <h2 id={titleId} className="text-lg font-bold text-primary-wh40k">
          {mode === 'add' ? 'Add a goal' : 'Edit goal'}
        </h2>
        {changed && (
          <p
            role="alert"
            className="rounded-lg border border-(--card-border) bg-(--bg-secondary) p-3 text-sm"
          >
            This goal changed in another tab. Save your draft as a new goal or
            cancel to see the latest list.
          </p>
        )}
        {hint && <p className="text-sm text-secondary-wh40k">{hint}</p>}
        <Field id={`${base}-title`} label="Title" error={errors.title}>
          <Input
            {...props('title')}
            className={inputClass}
            autoComplete="off"
            aria-required="true"
            placeholder="What do you want to achieve?"
          />
        </Field>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          <Field id={`${base}-target`} label="Target" error={errors.target}>
            <Input
              {...props('target')}
              className={inputClass}
              inputMode="decimal"
              autoComplete="off"
              placeholder="Optional"
            />
          </Field>
          <Field id={`${base}-current`} label="Current" error={errors.current}>
            <Input
              {...props('current')}
              className={inputClass}
              inputMode="decimal"
              autoComplete="off"
              placeholder="Optional"
            />
          </Field>
          <div className="col-span-2 sm:col-span-1">
            <Field id={`${base}-unit`} label="Unit" error={errors.unit}>
              <Input
                {...props('unit')}
                className={inputClass}
                autoComplete="off"
                placeholder="levels, damage…"
              />
            </Field>
          </div>
        </div>
        <Field
          id={`${base}-dueDate`}
          label="Due date"
          hint="Optional."
          error={errors.dueDate}
        >
          <Input
            {...props('dueDate', true)}
            type="date"
            className={inputClass}
          />
        </Field>
        <Field
          id={`${base}-note`}
          label="Note"
          hint={`Optional. ${draft.note.length}/${MAX_NOTE_LENGTH}`}
          error={errors.note}
        >
          <Textarea
            {...props('note', true)}
            rows={2}
            className="text-base sm:text-sm"
          />
        </Field>
        {formError && (
          <p role="alert" className="text-sm font-medium text-(--danger)">
            {formError}
          </p>
        )}
        <div className="flex flex-col-reverse gap-2 pt-1 sm:flex-row sm:justify-end sm:gap-3">
          <Button
            type="button"
            variant="outline"
            onClick={onCancel}
            className="min-h-11"
          >
            Cancel
          </Button>
          <Button type="submit" className="min-h-11">
            {changed
              ? 'Save as new goal'
              : mode === 'add'
                ? 'Add goal'
                : 'Save changes'}
          </Button>
        </div>
      </form>
    </ModalShell>
  )
}

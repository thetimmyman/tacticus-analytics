'use client'

import { useId, useRef, useState } from 'react'
import { useMutation } from '@tanstack/react-query'
import { Loader2, Minus, Plus, Undo2 } from 'lucide-react'
import {
  saveTargetToken,
  type SaveTargetTokenInput
} from '@/app/lib/boss-ops/persist-target-token'

const stepButton =
  'inline-flex size-11 items-center justify-center rounded-lg border border-(--card-border) bg-(--dropdown-bg-solid) text-secondary-wh40k hover:text-primary-wh40k hover:inset-ring-1 disabled:cursor-not-allowed disabled:opacity-60'

type TargetEditorProps = {
  label: string
  value: number | null
  target: Required<Omit<SaveTargetTokenInput, 'targetTokens' | 'skip'>>
  onSaved: () => Promise<void>
}

// The identity comes from the rotation. Editing this value must never change
// a prime's skip flag or the notes managed on the Targets page.
export function TargetEditor({
  label,
  value,
  target,
  onSaved
}: TargetEditorProps) {
  const [draft, setDraft] = useState<string | null>(null)
  const field = useRef<HTMLInputElement>(null)
  const helpId = useId()
  const text = draft ?? (value != null ? String(value) : '')
  const number = Number(text)
  const valid =
    /^(?:\d+(?:\.\d*)?|\.\d+)$/.test(text.trim()) &&
    Number.isFinite(number) &&
    number > 0
  const invalid = draft !== null && !valid
  const changed = draft !== null && (!valid || number !== value)

  const mutation = useMutation({
    mutationFn: (targetTokens: number) =>
      saveTargetToken({ ...target, targetTokens }),
    onSuccess: async () => {
      await onSaved()
      setDraft(null)
    }
  })
  const busy = mutation.isPending
  const edit = (next: string | null) => {
    if (busy) return
    mutation.reset()
    setDraft(next)
  }
  const reset = () => {
    edit(null)
    field.current?.focus()
  }
  const step = (delta: number) => {
    const current = valid ? number : (value ?? 0)
    edit(String(Math.max(1, Math.round((current + delta) * 100) / 100)))
  }
  const save = () => {
    if (valid && changed && !busy) mutation.mutate(number)
  }
  return (
    <div className="min-w-0 space-y-1">
      <div className="flex items-center gap-1">
        <button
          type="button"
          className={stepButton}
          disabled={busy || (valid ? number : (value ?? 0)) <= 1}
          onClick={() => step(-1)}
          aria-label={'Decrease target tokens for ' + label}
        >
          <Minus size={16} aria-hidden />
        </button>
        <input
          ref={field}
          value={text}
          onChange={(e) => edit(e.target.value)}
          onKeyDown={(e) => {
            if (e.nativeEvent.isComposing) return
            if (e.key === 'Enter') {
              e.preventDefault()
              save()
            }
            if (e.key === 'Escape' && draft !== null) {
              e.preventDefault()
              e.stopPropagation()
              reset()
            }
          }}
          aria-label={'Target tokens for ' + label}
          aria-invalid={invalid}
          aria-describedby={changed ? helpId : undefined}
          readOnly={busy}
          inputMode="decimal"
          placeholder="—"
          className="min-h-11 min-w-0 flex-1 rounded-lg border border-(--card-border) bg-(--dropdown-bg-solid) px-1 text-center text-base font-semibold text-primary-wh40k tabular-nums aria-invalid:border-current sm:text-sm"
        />
        <button
          type="button"
          className={stepButton}
          disabled={busy}
          onClick={() => step(1)}
          aria-label={'Increase target tokens for ' + label}
        >
          <Plus size={16} aria-hidden />
        </button>
        <button
          type="button"
          disabled={busy || !changed || !valid}
          onClick={save}
          aria-label={'Save target tokens for ' + label}
          className="inline-flex min-h-11 min-w-16 items-center justify-center rounded-lg bg-(--accent) px-3 text-sm font-semibold text-on-accent-wh40k hover:filter-none disabled:cursor-not-allowed disabled:bg-(--hover-bg) disabled:text-secondary-wh40k"
        >
          {busy ? (
            <Loader2
              size={16}
              className="motion-safe:animate-spin"
              aria-hidden
            />
          ) : (
            'Save'
          )}
        </button>
      </div>
      {changed && (
        <div className="flex items-center justify-between gap-1">
          <span
            id={helpId}
            className="text-xs font-medium text-secondary-wh40k"
          >
            {mutation.isError ? (
              <span role="alert">Couldn’t save. Try again.</span>
            ) : invalid ? (
              'Enter a number greater than 0.'
            ) : busy ? (
              <span role="status">Saving…</span>
            ) : (
              'Unsaved · ' +
              (value == null ? 'No prior target' : 'Was ' + value)
            )}
          </span>
          <button
            type="button"
            disabled={busy}
            onClick={reset}
            aria-label={'Undo changes for ' + label}
            className="inline-flex min-h-11 shrink-0 items-center gap-1 rounded-lg px-2 text-sm font-medium text-primary-wh40k hover:underline"
          >
            <Undo2 aria-hidden size={14} /> Undo
          </button>
        </div>
      )}
      {mutation.isSuccess && mutation.variables === value && (
        <p role="status" className="text-xs font-medium text-secondary-wh40k">
          Saved
        </p>
      )}
    </div>
  )
}

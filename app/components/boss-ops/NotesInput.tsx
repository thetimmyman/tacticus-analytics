'use client'

import { useId, useState } from 'react'
import { PencilLine } from 'lucide-react'
import { ModalShell } from '@/app/components/ui/ModalShell'

export function NotesInput({
  label,
  value,
  disabled,
  placeholder,
  onChange
}: {
  label: string
  value: string
  disabled: boolean
  placeholder: string
  onChange: (value: string) => void | Promise<void>
}) {
  const [open, show] = useState(false)
  const [draft, edit] = useState('')
  const [saving, save] = useState(false)
  const [failed, fail] = useState(false)
  const title = useId()
  const action = disabled ? 'View' : value.trim() ? 'Edit' : 'Add'
  const applyDraft = async () => {
    if (saving || disabled) return
    save(true)
    fail(false)
    try {
      await onChange(draft)
      show(false)
    } catch {
      fail(true)
    } finally {
      save(false)
    }
  }
  return (
    <div className="min-w-0">
      <div className="flex items-center justify-between gap-2">
        <span className="text-sm font-semibold">{label}</span>
        <button
          type="button"
          className="inline-flex min-h-11 min-w-11 items-center justify-center gap-1 rounded-lg px-2 text-sm font-semibold hover:bg-(--hover-bg)"
          aria-haspopup="dialog"
          aria-label={action + ' ' + label}
          disabled={disabled && !value.trim()}
          onClick={() => {
            edit(value)
            fail(false)
            show(true)
          }}
        >
          <PencilLine className="size-4" aria-hidden />
          {action}
        </button>
      </div>
      <p className="line-clamp-3 text-sm whitespace-pre-wrap text-secondary-wh40k wrap-anywhere">
        {value.trim() ? value : 'No notes yet.'}
      </p>
      {open && (
        <ModalShell
          size="md"
          titleId={title}
          onClose={saving ? undefined : () => show(false)}
          closeOnBackdropClick={false}
          showCloseButton={false}
        >
          <h2 id={title} className="text-lg font-bold wrap-anywhere">
            {label}
          </h2>
          <div>
            <textarea
              aria-label={label}
              className="max-h-[52dvh] w-full resize-y rounded-lg border border-(--card-border) bg-(--bg-primary) p-3 text-base text-primary-wh40k placeholder:text-secondary-wh40k"
              rows={10}
              value={draft}
              readOnly={saving || disabled}
              onChange={(e) => edit(e.target.value)}
              placeholder={placeholder}
            />
            <p className="mt-1 text-right text-xs text-secondary-wh40k tabular-nums">
              {draft.length} characters
            </p>
          </div>
          {failed && (
            <p role="alert" className="text-sm font-semibold">
              Save failed. Your draft is still here. Try again.
            </p>
          )}
          <div className="flex flex-wrap items-center justify-end gap-2 text-sm">
            {!disabled && (
              <button
                type="button"
                disabled={saving || !draft}
                onClick={() => edit('')}
                className="mr-auto min-h-11 rounded-lg px-2 hover:bg-(--hover-bg) disabled:opacity-60"
              >
                Clear
              </button>
            )}
            <button
              type="button"
              disabled={saving}
              onClick={() => show(false)}
              className="min-h-11 rounded-lg border border-(--card-border) px-3"
            >
              {disabled ? 'Close' : 'Cancel'}
            </button>
            {!disabled && (
              <button
                type="button"
                disabled={saving}
                onClick={() => void applyDraft()}
                className="min-h-11 rounded-lg bg-linear-to-r/srgb from-(--cta-from) to-(--cta-to) px-3 font-semibold text-on-cta-wh40k hover:filter-none disabled:opacity-60"
              >
                {saving ? 'Saving…' : 'Apply notes'}
              </button>
            )}
          </div>
        </ModalShell>
      )}
    </div>
  )
}

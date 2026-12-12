'use client'

import { useId, useState, useRef, type ReactNode } from 'react'
import { Button } from '@tacticus/ui-kit'
import { ModalShell } from '@/app/components/ui/ModalShell'

export const fieldStyle =
  'mt-1 block min-h-11 w-full min-w-0 rounded-lg border border-(--card-border) bg-(--bg-secondary) px-3 text-sm font-normal text-primary-wh40k placeholder-(--text-secondary)'
export const primaryStyle =
  'no-transition h-auto! min-h-11 bg-linear-to-r/srgb from-(--cta-from) to-(--cta-to) px-3! text-sm font-semibold text-on-cta-wh40k hover:filter-none'
export const labelStyle =
  'block min-w-0 text-sm font-semibold text-primary-wh40k'

export function GuildDialog({
  title,
  dirty,
  busy,
  onCancel,
  children
}: {
  title: string
  dirty: boolean
  busy: boolean
  onCancel: () => void
  children: (cancel: () => void) => ReactNode
}) {
  const id = useId()
  const [checking, setChecking] = useState(false)
  const previous = useRef<HTMLElement | null>(null)
  function cancel() {
    if (busy) return
    if (!dirty) {
      onCancel()
      return
    }
    previous.current =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null
    setChecking(true)
  }
  function keep() {
    setChecking(false)
    requestAnimationFrame(() => previous.current?.focus())
  }
  return (
    <ModalShell
      size="md"
      titleId={id}
      onClose={busy ? undefined : checking ? keep : cancel}
      closeOnBackdropClick={!busy && !checking}
      showCloseButton={!checking && !busy}
      contentClassName="space-y-3! bg-(--dropdown-bg-solid)! p-3! sm:p-4!"
    >
      <h2
        id={id}
        className="flex min-h-10 items-center text-lg font-bold wrap-anywhere"
      >
        {checking ? 'Discard changes?' : title}
      </h2>
      {checking && (
        <div className="space-y-3">
          <p className="text-sm text-secondary-wh40k">
            Unsaved changes to this guild will be lost.
          </p>
          <div className="flex flex-wrap justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              className="min-h-11 text-sm"
              ref={(el) => {
                if (el) el.focus()
              }}
              onClick={keep}
            >
              Keep editing
            </Button>
            <Button
              type="button"
              variant="danger"
              className="min-h-11 text-sm"
              onClick={onCancel}
            >
              Discard changes
            </Button>
          </div>
        </div>
      )}
      <div hidden={checking}>{children(cancel)}</div>
    </ModalShell>
  )
}

export function GuildFooter({
  onCancel,
  busy,
  disabled,
  label,
  warning,
  error
}: {
  onCancel: () => void
  busy: boolean
  disabled?: boolean
  label: string
  warning?: boolean
  error?: string | null
}) {
  return (
    <div className="space-y-2 border-t border-(--card-border) pt-3">
      {error && (
        <p
          role="alert"
          className="rounded-md border-l-2 border-(--danger) bg-(--hover-bg) px-2 py-1.5 text-sm wrap-anywhere text-primary-wh40k"
        >
          {error}
        </p>
      )}
      <div className="flex flex-wrap items-center justify-end gap-2">
        <Button
          type="button"
          aria-label="Cancel editing"
          variant="outline"
          className="min-h-11 px-3! text-sm"
          onClick={onCancel}
          disabled={busy}
        >
          Cancel
        </Button>
        <Button
          type="submit"
          variant={warning ? 'danger' : 'default'}
          className={warning ? 'min-h-11 px-3! text-sm' : primaryStyle}
          disabled={disabled || busy}
        >
          {busy ? 'Saving…' : label}
        </Button>
      </div>
    </div>
  )
}

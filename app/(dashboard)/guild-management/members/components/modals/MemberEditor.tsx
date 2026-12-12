'use client'

import { useId, type ReactNode } from 'react'
import { Button } from '@tacticus/ui-kit'
import { ModalShell } from '@/app/components/ui/ModalShell'
import { MemberName } from '@/app/components/ui/MemberName'
import type { BaseModalProps } from './types'

type MemberEditorProps = Pick<BaseModalProps, 'member' | 'onClose'> & {
  title: string
  busy: boolean
  saveLabel: string
  onSave: () => void
  disabled?: boolean
  failed?: boolean
  children: ReactNode
  wide?: boolean
}

export function MemberEditor({
  member,
  title,
  busy,
  saveLabel,
  onSave,
  onClose,
  disabled,
  failed,
  children,
  wide
}: MemberEditorProps) {
  const id = useId()
  return (
    <ModalShell
      titleId={id}
      onClose={busy ? undefined : onClose}
      size={wide ? 'lg' : 'md'}
      contentClassName="flex flex-col gap-3 bg-(--dropdown-bg-solid)! space-y-0! p-4! [@media(max-height:28rem)]:block [@media(max-height:28rem)]:space-y-3!"
    >
      <h2
        id={id}
        className="shrink-0 wrap-anywhere text-lg font-semibold leading-tight"
      >
        {title}
        <span className="mt-0.5 block text-sm font-medium text-secondary-wh40k">
          <MemberName value={member.display_name} fallback="Guild member" />
        </span>
      </h2>
      <div className="min-h-0 overflow-y-auto overscroll-contain [@media(max-height:28rem)]:overflow-visible">
        <fieldset
          disabled={busy}
          aria-busy={busy}
          className="min-w-0 space-y-3 p-1 text-sm [&_input]:min-h-11 [&_select]:min-h-11 [&_:is(textarea,select,input)]:text-base sm:[&_:is(textarea,select,input)]:text-sm [&_button]:min-h-11"
        >
          {children}
        </fieldset>
      </div>
      {failed && (
        <p role="alert" className="text-sm text-primary-wh40k">
          Couldn’t save your changes. Your edits are still here. Try again.
        </p>
      )}
      <div className="flex shrink-0 flex-wrap justify-end gap-2 border-t border-(--card-border) pt-3 [&_button]:min-h-11">
        <Button variant="ghost" onClick={onClose} disabled={busy}>
          Cancel
        </Button>
        <Button onClick={onSave} disabled={disabled || busy}>
          {busy ? 'Saving…' : saveLabel}
        </Button>
      </div>
    </ModalShell>
  )
}

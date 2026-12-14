'use client'

import { useRef, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { Content } from '@radix-ui/react-dialog'
import { X } from 'lucide-react'
import {
  RadixDialog,
  RadixDialogTrigger,
  RadixDialogPortal,
  RadixDialogOverlay,
  RadixDialogClose,
  RadixDialogTitle,
  RadixDialogDescription
} from '@tacticus/ui-kit/radix-dialog'
import { useMediaQuery } from '@/app/lib/hooks/useMediaQuery'
import { useCornerDock } from '@/app/providers/CornerDockContext'
import { CORNER_STACK_SYNC_SLOT_CLASS } from './corner-stack'

export function SyncStatusDialog({
  description,
  icon,
  children
}: {
  description: string
  icon: ReactNode
  children: ReactNode
}) {
  const { desktop, mobile } = useCornerDock()
  const wide = useMediaQuery('(min-width: 64rem)')
  const slot = wide ? desktop : mobile
  const source = useRef<HTMLButtonElement>(null)
  const close = useRef<HTMLButtonElement>(null)
  const trigger = (
    <RadixDialogTrigger
      ref={source}
      className={
        slot
          ? 'inline-flex h-11 min-w-11 items-center justify-center gap-1.5 rounded-lg text-sm font-medium text-primary-wh40k hover:bg-(--hover-bg) focus-visible:outline-2 xl:px-2'
          : 'inline-flex min-h-11 min-w-11 items-center justify-center gap-1.5 rounded-xl border border-(--card-border) bg-(--dropdown-bg-solid) px-3 text-sm font-semibold text-primary-wh40k shadow-md hover:border-(--primary) focus-visible:outline-2'
      }
      aria-label={'Open sync status panel: ' + description}
    >
      {icon}
      <span className={slot ? 'sr-only xl:not-sr-only' : undefined}>Sync</span>
    </RadixDialogTrigger>
  )

  return (
    <RadixDialog>
      {slot ? (
        createPortal(trigger, slot)
      ) : (
        <div className={CORNER_STACK_SYNC_SLOT_CLASS}>{trigger}</div>
      )}
      <RadixDialogPortal>
        <RadixDialogOverlay />
        <Content
          onCloseAutoFocus={(event) => {
            if (source.current) {
              event.preventDefault()
              source.current.focus({ preventScroll: true })
            }
          }}
          onOpenAutoFocus={(event) => {
            event.preventDefault()
            close.current?.focus({ preventScroll: true })
          }}
          className="fixed inset-0 z-50 m-auto h-fit max-h-[calc(100dvh_-_2rem_-_env(safe-area-inset-top)_-_env(safe-area-inset-bottom))] w-[min(27rem,calc(100%_-_1.5rem))] overflow-y-auto overscroll-contain rounded-xl border border-(--card-border) bg-(--dropdown-bg-solid) text-primary-wh40k shadow-xl"
        >
          <div className="sticky top-0 z-1 flex items-center justify-between gap-2 border-b border-(--card-border) bg-(--dropdown-bg-solid) py-1 pr-1.5 pl-4">
            <RadixDialogTitle>Guild sync</RadixDialogTitle>
            <RadixDialogClose
              ref={close}
              className="grid size-11 place-items-center rounded-lg text-secondary-wh40k hover:bg-(--hover-bg) focus-visible:outline-2 focus-visible:-outline-offset-2"
              aria-label="Collapse sync status panel"
            >
              <X size={20} aria-hidden />
            </RadixDialogClose>
          </div>
          <RadixDialogDescription className="sr-only">
            Check when raid data last changed or request a guild update.
          </RadixDialogDescription>
          <div className="p-3.5 sm:p-4 [&_a]:scroll-mt-16 [&_button]:scroll-mt-16">
            {children}
          </div>
        </Content>
      </RadixDialogPortal>
    </RadixDialog>
  )
}

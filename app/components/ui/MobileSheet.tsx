'use client'

import { X } from 'lucide-react'
import { useEffect, useRef, type KeyboardEvent } from 'react'
import { createPortal } from 'react-dom'
import { useHasMounted } from '@/app/lib/hooks/useHasMounted'

export interface MobileSheetProps {
  isOpen: boolean
  onClose: () => void
  title: string
  children: React.ReactNode
  desktopBreakpoint?: 'lg' | 'xl' | 'none'
  outerClassName?: string
  contentClassName?: string
  outerProps?: Record<string, string | undefined>
}

export function MobileSheet({
  isOpen,
  onClose,
  title,
  children,
  desktopBreakpoint = 'lg',
  outerClassName = '',
  contentClassName = '',
  outerProps
}: MobileSheetProps) {
  const mounted = useHasMounted()
  const dialogRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!isOpen || !mounted) return
    const previous =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null
    const overflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    dialogRef.current?.querySelector('button')?.focus()
    return () => {
      document.body.style.overflow = overflow
      previous?.focus()
    }
  }, [isOpen, mounted])
  if (!isOpen || !mounted) return null

  const handleDialogKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    // Child editors portal to the body. Their keyboard events also bubble through React.
    if (
      event.defaultPrevented ||
      !event.currentTarget.contains(event.target as Node)
    )
      return
    if (event.key === 'Escape') {
      event.preventDefault()
      onClose()
      return
    }
    if (event.key !== 'Tab') return
    const focusable = Array.from(
      event.currentTarget.querySelectorAll<HTMLElement>(
        'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
      )
    ).filter((el) => el.getClientRects().length > 0)
    const first = focusable[0] ?? event.currentTarget
    const last = focusable.at(-1) ?? event.currentTarget
    if (
      event.shiftKey &&
      (document.activeElement === first ||
        document.activeElement === event.currentTarget)
    ) {
      event.preventDefault()
      last.focus()
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault()
      first.focus()
    }
  }
  const breakpointClass =
    desktopBreakpoint === 'none'
      ? ''
      : desktopBreakpoint === 'xl'
        ? 'xl:hidden'
        : 'lg:hidden'
  return createPortal(
    <div
      className={`fixed inset-0 z-50 flex items-end justify-center bg-black/60 sm:items-center sm:p-4 ${outerClassName} ${breakpointClass}`}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
      {...outerProps}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        ref={dialogRef}
        tabIndex={-1}
        onKeyDown={handleDialogKeyDown}
        className={`relative flex max-h-[92dvh] w-full min-w-0 max-w-xl flex-col overflow-hidden rounded-t-2xl border border-(--card-border) bg-(--dropdown-bg-solid) text-primary-wh40k shadow-2xl sm:rounded-2xl ${contentClassName}`}
      >
        <div className="flex shrink-0 items-center justify-between gap-2 border-b border-(--card-border) py-1 pr-1 pl-4">
          <h2 className="min-w-0 text-base font-bold wrap-anywhere">{title}</h2>
          <button
            onClick={onClose}
            type="button"
            className="inline-grid size-11 shrink-0 place-items-center rounded-lg hover:bg-(--hover-bg)"
            aria-label={'Close ' + title}
          >
            <X size={18} aria-hidden />
          </button>
        </div>
        <div className="min-h-0 overflow-y-auto overscroll-contain px-(--kit-pad) pt-2 pb-[max(var(--kit-pad),env(safe-area-inset-bottom))]">
          {children}
        </div>
      </div>
    </div>,
    document.body
  )
}

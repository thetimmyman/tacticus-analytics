'use client'

import {
  useEffect,
  useId,
  useMemo,
  useRef,
  type ReactNode,
  type KeyboardEvent as ReactKeyboardEvent
} from 'react'
import { createPortal } from 'react-dom'
import { useHasMounted } from '@/app/lib/hooks/useHasMounted'
import clsx from 'clsx'
import { ScreenReaderOnly } from './ScreenReaderOnly'

interface ModalShellProps {
  children: ReactNode
  /** Defaults to `lg` (`max-w-3xl`). */
  size?: 'sm' | 'md' | 'lg' | 'xl'
  /** ESC (and optionally backdrop click) calls this; omitted, the consumer renders its own close UI. */
  onClose?: () => void
  /** Backdrop click closes (requires `onClose`). Defaults to true. */
  closeOnBackdropClick?: boolean
  /** Heading id for `aria-labelledby`; otherwise `aria-label` is used. */
  titleId?: string
  descriptionId?: string
  ariaLabel?: string
  closeLabel?: string
  /** Renders a top-right `×` (default when `onClose` is set). */
  showCloseButton?: boolean
  className?: string
  contentClassName?: string
}

const sizeClass = {
  sm: 'max-w-md',
  md: 'max-w-xl',
  lg: 'max-w-3xl',
  xl: 'max-w-5xl'
} as const

const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  'textarea:not([disabled])',
  'input:not([disabled])',
  'select:not([disabled])',
  '[tabindex]:not([tabindex="-1"])'
].join(',')

function focusableControls(dialog: HTMLElement) {
  return Array.from(
    dialog.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)
  ).filter(
    (el) =>
      !el.matches(':disabled,[disabled]') &&
      !el.closest('[hidden],[inert],[aria-hidden="true"]')
  )
}

// Each shell portals to the body. Only the newest one owns keyboard input,
// including while its confirmation buttons are disabled during a request.
function isFrontDialog(dialog: HTMLElement | null) {
  if (!dialog) return false
  const frames = document.querySelectorAll('[role="dialog"][data-modal-id]')
  return frames[frames.length - 1] === dialog
}

// A transformed tab panel or card becomes the containing block for fixed children.
// Keep every backdrop anchored to the viewport, including in long reports.
export function ModalShell(props: ModalShellProps) {
  const mounted = useHasMounted()
  return mounted ? createPortal(<ModalFrame {...props} />, document.body) : null
}

function ModalFrame({
  children,
  size = 'lg',
  onClose,
  closeOnBackdropClick = true,
  titleId,
  descriptionId,
  ariaLabel = 'Dialog',
  closeLabel = 'Close dialog',
  showCloseButton,
  className,
  contentClassName
}: ModalShellProps) {
  const dialogRef = useRef<HTMLDivElement | null>(null)
  // Remember the opener to restore focus on unmount (SSR-guarded).
  const previouslyFocused = useMemo<HTMLElement | null>(() => {
    if (typeof document === 'undefined') return null
    const active = document.activeElement
    return active instanceof HTMLElement ? active : null
  }, [])

  // Document-level so ESC works even with focus on the backdrop.
  useEffect(() => {
    if (!onClose) return undefined
    const handler = (event: KeyboardEvent) => {
      if (
        event.key === 'Escape' &&
        !event.defaultPrevented &&
        isFrontDialog(dialogRef.current)
      ) {
        if (event.target instanceof Element) {
          const owner = event.target.closest(
            '[role="dialog"],[role="alertdialog"]'
          )
          if (owner && owner !== dialogRef.current) return
        }
        event.preventDefault()
        event.stopPropagation()
        onClose()
      }
    }
    document.addEventListener('keydown', handler)
    return () => document.removeEventListener('keydown', handler)
  }, [onClose])

  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return undefined
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const focusTimer = window.setTimeout(() => {
      if (!isFrontDialog(dialog)) return
      const focusable = focusableControls(dialog)[0]
      if (focusable) {
        focusable.focus()
      } else {
        dialog.focus()
      }
    }, 0)
    return () => {
      window.clearTimeout(focusTimer)
      document.body.style.overflow = previousOverflow
      if (previouslyFocused && document.body.contains(previouslyFocused)) {
        previouslyFocused.focus()
      }
    }
  }, [previouslyFocused])

  // Focus trap on the dialog's onKeyDown, so it never traps on stale nodes.
  const handleKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    if (event.key !== 'Tab' || event.defaultPrevented) return
    const dialog = dialogRef.current
    if (
      !dialog ||
      !isFrontDialog(dialog) ||
      !(event.target instanceof Node && dialog.contains(event.target))
    )
      return
    const focusables = focusableControls(dialog)
    if (focusables.length === 0) {
      // A busy confirmation can temporarily disable every button.
      event.preventDefault()
      dialog.focus()
      return
    }
    const first = focusables[0]!
    const last = focusables[focusables.length - 1]!
    const active = document.activeElement as HTMLElement | null
    if (event.shiftKey) {
      if (active === first || active === dialog || !dialog.contains(active)) {
        event.preventDefault()
        last.focus()
      }
    } else {
      if (active === last) {
        event.preventDefault()
        first.focus()
      }
    }
  }

  const handleBackdropMouseDown = (event: React.MouseEvent<HTMLDivElement>) => {
    if (!onClose || !closeOnBackdropClick) return
    if (event.target === event.currentTarget) {
      onClose()
    }
  }

  const fallbackId = useId()
  const labelledBy = titleId ?? undefined
  const labelledProps = labelledBy
    ? { 'aria-labelledby': labelledBy }
    : { 'aria-label': ariaLabel }

  const renderClose = showCloseButton ?? Boolean(onClose)

  return (
    <div
      className={clsx(
        'fixed inset-0 z-60 flex items-center justify-center bg-black/60 p-3 backdrop-blur-xs sm:p-4',
        className
      )}
      onMouseDown={handleBackdropMouseDown}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        tabIndex={-1}
        onKeyDown={handleKeyDown}
        data-modal-id={fallbackId}
        {...labelledProps}
        aria-describedby={descriptionId}
        className={clsx(
          'card-wh40k relative max-h-[calc(100dvh_-_2rem)] w-full min-w-0 space-y-4 overflow-y-auto overscroll-contain p-4 text-primary-wh40k shadow-xl outline-hidden sm:p-6',
          renderClose && onClose && '[&>button:first-child+*]:pr-11',
          sizeClass[size],
          contentClassName
        )}
      >
        {renderClose && onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label={closeLabel}
            className="absolute top-1.5 right-1.5 inline-flex h-11 w-11 items-center justify-center rounded-lg sm:top-3 sm:right-3 text-secondary-wh40k hover:text-primary-wh40k hover:bg-(--bg-secondary) transition-colors duration-fast focus:outline-hidden focus:ring-2 focus:ring-(--accent)"
          >
            <span aria-hidden="true" className="text-2xl leading-none">
              ×
            </span>
            <ScreenReaderOnly>{closeLabel}</ScreenReaderOnly>
          </button>
        )}
        {children}
      </div>
    </div>
  )
}

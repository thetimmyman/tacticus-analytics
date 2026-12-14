'use client'

import React, { useEffect, useLayoutEffect, useRef, useState } from 'react'
import {
  ToastProvider as ToastContextProvider,
  useToastContext,
  type Toast
} from '@/app/hooks/useToast'
import {
  X,
  CheckCircle,
  AlertCircle,
  Info,
  AlertTriangle,
  ChevronDown
} from 'lucide-react'

const treatments = {
  success: { icon: CheckCircle, label: 'Success', color: 'text-(--success)' },
  warning: { icon: AlertTriangle, label: 'Warning', color: 'text-(--warning)' },
  error: { icon: AlertCircle, label: 'Error', color: 'text-(--danger)' },
  info: { icon: Info, label: 'Information', color: 'text-primary-wh40k' }
}

function Notice({ item, close }: { item: Toast; close: () => void }) {
  const { icon: Icon, label, color } = treatments[item.type]
  return (
    <li
      data-notice={item.id}
      className="relative flex min-w-0 items-start gap-2 rounded-xl border border-(--card-border) bg-(--dropdown-bg-solid) pl-3.5 text-sm shadow-md"
    >
      <span
        className={
          'absolute top-3 bottom-3 left-0 w-1 rounded-r-full bg-current ' +
          color
        }
        aria-hidden
      />
      <Icon aria-hidden className={'mt-3 shrink-0 ' + color} size={18} />
      <div className="min-w-0 flex-1 space-y-0.5 py-2.5 wrap-anywhere">
        <p id={item.id} className="font-semibold text-primary-wh40k">
          <span className="sr-only">{label + '. '}</span>
          <span>{item.title}</span>
        </p>
        {item.description && (
          <p className="leading-5 text-secondary-wh40k">{item.description}</p>
        )}
      </div>
      <button
        type="button"
        className="grid size-11 shrink-0 place-items-center rounded-xl text-primary-wh40k hover:bg-(--hover-bg) focus-visible:outline-2 focus-visible:-outline-offset-4"
        aria-label="Close notification"
        aria-describedby={item.id}
        onClick={close}
      >
        <X size={18} aria-hidden />
      </button>
    </li>
  )
}

function ToastContainer() {
  const { toasts, removeToast, clearToasts, setReading } = useToastContext()
  const region = useRef<HTMLElement>(null)
  const previous = useRef<HTMLElement | null>(null)
  const [hover, setHover] = useState(false)
  const [focus, setFocus] = useState(false)
  const [covered, setCovered] = useState(false)
  const present = toasts.length > 0
  const [bottom, setBottom] = useState<boolean | null>(null)
  const [expanded, setExpanded] = useState(false)
  const [activeNotice, setActiveNotice] = useState<string>()
  const nextFocus = useRef(false)
  const earlier = toasts.length - 1
  const group =
    expanded ||
    (activeNotice != null &&
      activeNotice !== toasts.at(-1)?.id &&
      toasts.some((t) => t.id === activeNotice))
  useLayoutEffect(() => {
    if (earlier < 1) setExpanded(false)
    if (nextFocus.current) {
      nextFocus.current = false
      region.current
        ?.querySelector<HTMLButtonElement>('li button')
        ?.focus({ preventScroll: true })
    }
  }, [toasts, earlier])
  useEffect(() => {
    setReading(present && (hover || focus || covered))
    if (!present) {
      setBottom(null)
      setActiveNotice(undefined)
      setHover(false)
      setFocus(false)
    }
  }, [present, hover, focus, covered, setReading])

  useLayoutEffect(() => {
    const area = region.current
    if (!area || !present) return
    // When a modal isolates its contents, the message is still waiting to be read.
    // Live regions may be exempt from aria-hidden even though their controls
    // are behind a modal. The shared dialog portals mount on the body.
    const update = () =>
      setCovered(
        Boolean(
          area.closest('[aria-hidden="true"], [inert]') ||
          document.querySelector(
            '[role="dialog"][data-state="open"],[role="alertdialog"][data-state="open"],[aria-modal="true"],dialog[open]'
          )
        )
      )
    update()
    const observer = new MutationObserver(update)
    for (let el: HTMLElement | null = area; el; el = el.parentElement)
      observer.observe(el, {
        childList: el === document.body,
        attributes: true,
        attributeFilter: ['aria-hidden', 'inert']
      })
    return () => observer.disconnect()
  }, [present])

  useLayoutEffect(() => {
    const area = region.current
    const frame = area?.parentElement
    if (!area || !frame || !present) return
    // Account for both fixed navigation bars on short, landscape screens.
    // When the reader enters the list, give it the whole gap between them.
    const moveAside = () => {
      const target = document.activeElement
      const bounds = frame.getBoundingClientRect()
      if (!target || target === document.body || area.contains(target)) {
        area.style.removeProperty('max-height')
        return
      }
      const rect = target.getBoundingClientRect()
      if (
        rect.right <= bounds.left ||
        rect.left >= bounds.right ||
        rect.bottom <= bounds.top ||
        rect.top >= bounds.bottom
      ) {
        area.style.removeProperty('max-height')
        return
      }
      const above = rect.top - bounds.top
      const below = bounds.bottom - rect.bottom
      const available = Math.max(above, below) - 4
      setBottom(below > above)
      // A very tall editor can span the frame. Keep its notification
      // readable and the dismiss button reachable, even at high zoom.
      area.style.maxHeight = `min(23rem, max(3.5rem, ${available}px))`
    }
    moveAside()
    const observer =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(moveAside)
        : null
    observer?.observe(frame)
    document.addEventListener('focusin', moveAside)
    window.addEventListener('resize', moveAside)
    window.addEventListener('scroll', moveAside, true)
    return () => {
      observer?.disconnect()
      document.removeEventListener('focusin', moveAside)
      window.removeEventListener('resize', moveAside)
      window.removeEventListener('scroll', moveAside, true)
    }
  }, [present, toasts, focus])

  function dismiss(id?: string) {
    const area = region.current
    if (area?.contains(document.activeElement)) {
      const controls = Array.from(
        area.querySelectorAll<HTMLButtonElement>('li button')
      )
      const index = controls.indexOf(
        document.activeElement as HTMLButtonElement
      )
      const next = id ? (controls[index + 1] ?? controls[index - 1]) : null
      if (id && earlier > 0 && !next) nextFocus.current = true
      else if (next) next.focus()
      else if (previous.current?.isConnected)
        previous.current.focus({ preventScroll: true })
    }
    if (id) removeToast(id)
    else clearToasts()
  }

  return (
    <div
      className={
        'pointer-events-none fixed z-50 top-[calc(env(safe-area-inset-top)_+_min(var(--service-health-banner-offset,_0px),_12rem)_+_3.5rem)] bottom-[calc(var(--mobile-navigation-offset)_+_0.75rem)] right-[calc(0.75rem_+_env(safe-area-inset-right))] left-[calc(0.75rem_+_env(safe-area-inset-left))] ml-auto flex max-w-sm flex-col [@media(max-height:26rem)_and_(min-width:30rem)]:max-w-lg ' +
        (bottom === null
          ? 'justify-end sm:justify-start'
          : bottom
            ? 'justify-end'
            : 'justify-start')
      }
    >
      <section
        ref={region}
        hidden={present && covered}
        aria-label={present ? 'Notifications' : undefined}
        className={
          (present && covered ? 'hidden! ' : '') +
          'flex min-h-0 max-h-[23rem] flex-col overflow-y-auto overscroll-contain [@media(max-height:26rem)_and_(min-width:30rem)]:flex-row'
        }
        onPointerEnter={() => setHover(true)}
        onPointerLeave={() => setHover(false)}
        onFocusCapture={(event) => {
          const from = event.relatedTarget
          if (
            from instanceof HTMLElement &&
            !event.currentTarget.contains(from)
          )
            previous.current = from
          setActiveNotice(event.target.closest('li')?.dataset.notice)
          setFocus(true)
        }}
        onBlurCapture={(event) => {
          if (!(
            event.relatedTarget instanceof Node &&
            event.currentTarget.contains(event.relatedTarget)
          )) {
            setFocus(false)
            setActiveNotice(undefined)
          }
        }}
        onKeyDown={(event) => {
          if (event.defaultPrevented || event.key !== 'Escape') return
          const id =
            event.target instanceof HTMLElement
              ? event.target.closest('li')?.dataset.notice
              : null
          if (!id && !group) return
          event.preventDefault()
          event.stopPropagation()
          if (id) dismiss(id)
          else setExpanded(false)
        }}
      >
        {toasts.length > 1 && (
          <div className="pointer-events-auto mx-1 flex shrink-0 [@media(max-height:26rem)_and_(min-width:30rem)]:flex-col [@media(max-height:26rem)_and_(min-width:30rem)]:gap-0 [@media(max-height:26rem)_and_(min-width:30rem)]:self-start items-center justify-between gap-2 rounded-xl border border-(--card-border) bg-(--dropdown-bg-solid) text-sm text-primary-wh40k shadow-md">
            <button
              type="button"
              aria-label={
                group
                  ? 'Latest only'
                  : earlier +
                    (earlier === 1
                      ? ' earlier notification'
                      : ' earlier notifications')
              }
              aria-expanded={group}
              className="inline-flex min-h-11 items-center gap-1.5 rounded-lg px-3 font-semibold hover:bg-(--hover-bg) focus-visible:outline-2 focus-visible:-outline-offset-4"
              onClick={() => setExpanded(!group)}
            >
              <ChevronDown
                size={16}
                aria-hidden
                className={group ? 'rotate-180' : ''}
              />
              <span>{group ? 'Latest only' : earlier + ' earlier'}</span>
            </button>
            <button
              type="button"
              onClick={() => dismiss()}
              className="min-h-11 rounded-lg px-3 font-semibold hover:bg-(--hover-bg) focus-visible:outline-2 focus-visible:-outline-offset-4"
            >
              Dismiss all
            </button>
          </div>
        )}
        <ol
          aria-label="Notifications"
          aria-live="polite"
          aria-relevant="additions"
          className="pointer-events-auto min-h-0 min-w-0 w-full space-y-2 overflow-y-auto overscroll-contain p-1 empty:p-0"
        >
          {toasts
            .slice(group ? 0 : -1)
            .reverse()
            .map((item) => (
              <Notice
                key={item.id}
                item={item}
                close={() => dismiss(item.id)}
              />
            ))}
        </ol>
      </section>
    </div>
  )
}

export function ToastProvider({ children }: { children: React.ReactNode }) {
  return (
    <ToastContextProvider>
      {children}
      <ToastContainer />
    </ToastContextProvider>
  )
}

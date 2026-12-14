'use client'

import { useRef, useState, type MouseEvent } from 'react'

// A router link may cancel the browser's default click. Close the overlay on
// selection even then, and let an in-page destination keep keyboard focus
// instead of restoring it to a trigger behind the new section.
export function useNavigationOverlay() {
  const [open, setOpen] = useState(false)
  const destination = useRef('')
  const menuTrigger = useRef<HTMLButtonElement>(null)
  const escape = useRef(false)
  function onEscapeKeyDown() {
    escape.current = true
  }
  function onClickCapture(event: MouseEvent<HTMLElement>) {
    if (!(event.target instanceof Element)) return
    const link = event.target.closest('a[href]')
    if (!(link instanceof HTMLAnchorElement)) return
    const local =
      event.button === 0 &&
      !event.metaKey &&
      !event.shiftKey &&
      !event.ctrlKey &&
      !event.altKey &&
      link.target !== '_blank' &&
      !link.hasAttribute('download') &&
      link.origin === location.origin &&
      link.pathname === location.pathname
    destination.current = local ? link.hash.slice(1) : ''
    setOpen(false)
  }
  function onCloseAutoFocus(event: Event) {
    // Returning focus to a sticky header can otherwise discard a long
    // report's scroll position. Leave outside clicks to the nonmodal menu.
    const returning = escape.current
    escape.current = false
    if (returning && menuTrigger.current) {
      event.preventDefault()
      menuTrigger.current.focus({ preventScroll: true })
      destination.current = ''
      return
    }
    const id = destination.current
    destination.current = ''
    const target = id ? document.getElementById(id) : null
    if (!target || target.closest('[hidden]')) return
    target.focus({ preventScroll: true })
    if (document.activeElement === target) {
      event.preventDefault()
      target.scrollIntoView?.({ block: 'nearest' })
    }
  }
  return {
    open,
    setOpen,
    onClickCapture,
    onCloseAutoFocus,
    menuTrigger,
    onEscapeKeyDown
  }
}

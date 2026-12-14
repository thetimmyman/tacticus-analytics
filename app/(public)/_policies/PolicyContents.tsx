'use client'

import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type MouseEvent
} from 'react'
import { ChevronDown, List } from 'lucide-react'
import { ModalShell } from '@/app/components/ui/ModalShell'
import { useReadingSection } from '@/app/components/ui/useReadingSection'

function showSection(id: string) {
  const target = document.getElementById(id)
  target?.focus({ preventScroll: true })
  target?.scrollIntoView?.({ block: 'start' })
}

export function PolicyContents({
  sections
}: {
  sections: readonly { id: string; title: string }[]
}) {
  const ids = useMemo(() => sections.map((item) => item.id), [sections])
  const [linked, setLinked] = useState('')
  const [open, setOpen] = useState(false)
  const active = useReadingSection(ids, linked)
  const pending = useRef('')
  const list = useRef<HTMLElement>(null)
  const heading = useId()

  useEffect(() => {
    function readHash() {
      setLinked(window.location.hash.slice(1))
      setOpen(false)
    }
    readHash()
    window.addEventListener('hashchange', readHash)
    window.addEventListener('popstate', readHash)
    return () => {
      window.removeEventListener('hashchange', readHash)
      window.removeEventListener('popstate', readHash)
    }
  }, [])

  useEffect(() => {
    // The dialog restores the opener when dismissed. A selection then places
    // focus on the destination so the next Tab continues through the text.
    if (!open && pending.current) {
      showSection(pending.current)
      pending.current = ''
    }
  }, [open])

  useEffect(() => {
    const container = list.current
    if (!container || container.contains(document.activeElement)) return
    const target = container.querySelector('[aria-current="location"]')
    if (!target) return
    const { top, bottom } = target.getBoundingClientRect()
    const box = container.getBoundingClientRect()
    if (top < box.top) container.scrollTop += top - box.top
    if (bottom > box.bottom) container.scrollTop += bottom - box.bottom
  }, [active, open])

  function jump(event: MouseEvent<HTMLAnchorElement>, id: string) {
    if (
      event.defaultPrevented ||
      event.button !== 0 ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey ||
      !document.getElementById(id)
    )
      return
    event.preventDefault()
    if (window.location.hash !== '#' + id)
      window.history.pushState(window.history.state, '', '#' + id)
    setLinked(id)
    if (open) {
      pending.current = id
      setOpen(false)
    } else showSection(id)
  }
  const links = sections.map(({ id, title }) => (
    <a
      key={id}
      href={'#' + id}
      aria-current={id === active ? 'location' : undefined}
      onClick={(event) => jump(event, id)}
      className="flex min-h-11 items-center rounded-md border-l-2 border-transparent px-2 py-1.5 text-sm font-medium leading-snug text-secondary-wh40k hover:bg-(--hover-bg) focus-visible:-outline-offset-2 aria-[current=location]:border-(--accent) aria-[current=location]:bg-(--hover-bg) aria-[current=location]:font-semibold aria-[current=location]:text-primary-wh40k"
    >
      {title}
    </a>
  ))
  return (
    <div className="sticky top-16 z-20 min-w-0 self-start rounded-xl border border-(--card-border) bg-(--dropdown-bg-solid) p-1 lg:top-20 lg:z-auto lg:bg-(--card-bg) lg:p-2 [@media(scripting:none)]:static">
      <button
        type="button"
        aria-expanded={open}
        aria-haspopup="dialog"
        onClick={(event) => {
          event.currentTarget.focus({ preventScroll: true })
          setOpen(true)
        }}
        className="flex min-h-11 w-full items-center gap-2 rounded-lg px-2 text-sm font-semibold hover:bg-(--hover-bg) lg:hidden [@media(scripting:none)]:hidden"
      >
        <List className="size-5 text-(--accent)" aria-hidden="true" />
        On this page
        <span className="ml-auto text-secondary-wh40k tabular-nums">
          {Math.max(1, ids.indexOf(active ?? '') + 1)} / {ids.length}
        </span>
        <ChevronDown className="size-4" aria-hidden="true" />
      </button>
      <p className="hidden px-2 py-2 text-sm font-bold lg:block">
        On this page
      </p>
      <nav
        aria-label="On this page"
        ref={list}
        className="hidden max-h-[calc(100dvh-10rem)] overflow-y-auto overscroll-contain lg:block [@media(scripting:none)]:block [@media(scripting:none)]:max-h-none"
      >
        {links}
      </nav>
      {open && (
        <ModalShell
          titleId={heading}
          onClose={() => setOpen(false)}
          closeLabel="Close contents"
          size="sm"
        >
          <h2 id={heading} className="text-lg font-bold tracking-tight">
            On this page
          </h2>
          <nav
            aria-label="Section links"
            className="max-h-[calc(100dvh-9rem)] overflow-y-auto overscroll-contain"
          >
            {links}
          </nav>
        </ModalShell>
      )}
    </div>
  )
}

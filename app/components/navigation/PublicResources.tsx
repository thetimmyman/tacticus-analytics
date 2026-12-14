'use client'
import { useState, useId, useEffect, useRef } from 'react'
import { BookOpen, ChevronDown, Menu, Users, X } from 'lucide-react'
import { ChromeLink as Link } from './ChromeLink'
import { helpLinks, communityLinks } from './public-resources'

const groups = [
  { label: 'Help', entries: helpLinks, icon: BookOpen },
  { label: 'Community', entries: communityLinks, icon: Users }
]

export function PublicResources({ pathname }: { pathname: string | null }) {
  const [open, setOpen] = useState(false)
  const id = useId()
  const root = useRef<HTMLDivElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const Icon = open ? X : Menu
  const current = groups.some(({ entries }) =>
    entries.some((link) => link.href === pathname)
  )
  useEffect(() => {
    setOpen(false)
  }, [pathname])
  useEffect(() => {
    if (!open) return
    function closeOutside(event: Event) {
      if (event.target instanceof Node && !root.current?.contains(event.target))
        setOpen(false)
    }
    document.addEventListener('pointerdown', closeOutside)
    document.addEventListener('focusin', closeOutside)
    return () => {
      document.removeEventListener('pointerdown', closeOutside)
      document.removeEventListener('focusin', closeOutside)
    }
  }, [open])
  return (
    <div
      ref={root}
      className="sm:relative"
      onKeyDown={(event) => {
        if (!open || event.defaultPrevented || event.key !== 'Escape') return
        event.stopPropagation()
        event.preventDefault()
        setOpen(false)
        trigger.current?.focus()
      }}
    >
      <button
        type="button"
        ref={trigger}
        className={
          'inline-flex min-h-11 min-w-11 items-center justify-center gap-1.5 rounded-md text-sm font-medium text-gray-200 hover:bg-white/10 hover:text-white aria-expanded:bg-white/15 sm:px-2 ' +
          (current ? 'bg-white/10' : '')
        }
        aria-label="Resources"
        aria-controls={open ? id : undefined}
        aria-expanded={open}
        onClick={() => setOpen((previous) => !previous)}
      >
        <Icon className="size-5 sm:hidden" aria-hidden="true" />
        <span className="hidden sm:inline">Resources</span>
        <ChevronDown
          aria-hidden="true"
          className={'hidden size-4 sm:block ' + (open ? 'rotate-180' : '')}
        />
      </button>
      {open && (
        <div
          id={id}
          role="group"
          aria-label="Resources"
          className="absolute inset-x-3 top-full grid max-h-[calc(100dvh-5rem)] gap-2 overflow-y-auto overscroll-contain rounded-xl border border-white/20 bg-gray-950 p-2 text-left text-white shadow-xl shadow-black/35 sm:inset-x-auto sm:left-1/2 sm:mt-1 sm:w-[24rem] sm:-translate-x-1/2 sm:grid-cols-[.82fr_1.18fr]"
        >
          {groups.map(({ label, entries, icon: GroupIcon }) => (
            <div key={label} className="min-w-0">
              <h2 className="flex items-center gap-2 px-2 pt-2 pb-1 text-xs font-semibold tracking-wide text-gray-300 uppercase">
                <GroupIcon className="size-4" aria-hidden="true" />
                {label}
              </h2>
              {entries.map(({ href, label }) => (
                <Link
                  key={href}
                  href={href}
                  aria-current={pathname === href ? 'page' : undefined}
                  onClick={() => setOpen(false)}
                  className="flex min-h-11 items-center rounded-lg px-2 py-1 text-sm font-medium text-gray-100 hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-white aria-[current=page]:bg-white/15"
                >
                  {label}
                </Link>
              ))}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

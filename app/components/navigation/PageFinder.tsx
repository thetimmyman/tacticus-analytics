'use client'

import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import { Check, CornerDownLeft, ExternalLink, Search } from 'lucide-react'
import {
  RadixDialog,
  RadixDialogContent,
  RadixDialogDescription,
  RadixDialogTitle,
  RadixDialogTrigger
} from '@tacticus/ui-kit/radix-dialog'
import { useNavigationOverlay } from './useNavigationOverlay'
import { getHrefWithSeason } from '@/app/lib/utils/navigation'
import { ChromeLink } from './ChromeLink'
import { resolveActiveSection } from './section-active'
import type { Workspace } from './workspaces'

interface PageFinderProps {
  /** Only the caller's visible workspace sections are searchable. */
  workspaces: Workspace[]
  currentSeason: string | null
  pathname: string
  compact?: boolean
}

export function PageFinder({
  workspaces,
  currentSeason,
  pathname,
  compact
}: PageFinderProps) {
  const { open, setOpen, onCloseAutoFocus, onClickCapture } =
    useNavigationOverlay()
  const trigger = useRef<HTMLButtonElement>(null)
  const previousFocus = useRef<HTMLElement | null>(null)

  useEffect(() => {
    const shortcut = (event: globalThis.KeyboardEvent) => {
      if (
        event.defaultPrevented ||
        event.isComposing ||
        !(event.ctrlKey || event.metaKey) ||
        event.key.toLowerCase() !== 'k' ||
        event.altKey ||
        event.shiftKey ||
        !trigger.current?.getClientRects().length ||
        document.querySelector(
          '[role="dialog"], [role="alertdialog"], [role="menu"]'
        ) ||
        (event.target instanceof HTMLElement &&
          (event.target.isContentEditable ||
            event.target.closest('input, textarea, select')))
      )
        return
      event.preventDefault()
      previousFocus.current =
        document.activeElement instanceof HTMLElement
          ? document.activeElement
          : null
      setOpen(true)
    }
    document.addEventListener('keydown', shortcut)
    return () => document.removeEventListener('keydown', shortcut)
  }, [setOpen])

  return (
    <RadixDialog open={open} onOpenChange={setOpen}>
      <RadixDialogTrigger
        ref={trigger}
        aria-label={compact ? 'Find a page' : undefined}
        aria-keyshortcuts="Control+k Meta+k"
        className={
          compact
            ? 'grid size-11 shrink-0 place-items-center rounded-lg text-primary-wh40k hover:bg-(--hover-bg) focus-visible:outline-2'
            : 'group flex h-11 items-center rounded-lg text-sm text-primary-wh40k focus-visible:outline-2'
        }
      >
        <span
          className={
            compact
              ? ''
              : 'flex h-9 min-w-44 items-center gap-2 rounded-lg border border-(--card-border) bg-(--surface-well) px-3 transition-colors group-hover:border-[color-mix(in_srgb,var(--primary)_60%,var(--card-border))] xl:min-w-56'
          }
        >
          <Search className="size-4" aria-hidden="true" />
          {!compact && (
            <>
              <span>Find a page</span>
              <kbd className="ml-auto rounded border border-(--card-border) bg-(--card-bg) px-1.5 py-0.5 font-mono text-micro font-semibold">
                Ctrl K
              </kbd>
            </>
          )}
        </span>
      </RadixDialogTrigger>
      <RadixDialogContent
        className="page-finder"
        onClickCapture={onClickCapture}
        onCloseAutoFocus={(event) => {
          const previous =
            previousFocus.current?.isConnected &&
            previousFocus.current !== document.body
              ? previousFocus.current
              : trigger.current
          previousFocus.current = null
          onCloseAutoFocus(event)
          if (!event.defaultPrevented && previous?.isConnected) {
            event.preventDefault()
            previous.focus({ preventScroll: true })
          }
        }}
      >
        {open && (
          <PageResults
            workspaces={workspaces}
            currentSeason={currentSeason}
            pathname={pathname}
          />
        )}
      </RadixDialogContent>
    </RadixDialog>
  )
}

function PageResults({ workspaces, currentSeason, pathname }: PageFinderProps) {
  const [query, setQuery] = useState('')
  const input = useRef<HTMLInputElement>(null)
  const list = useRef<HTMLUListElement>(null)
  const phrase = query.toLowerCase().trim()
  const terms = phrase.split(/\s+/u)
  const destinations = workspaces.flatMap((workspace) =>
    workspace.sections.map((section) => ({ workspace, section }))
  )
  const current = resolveActiveSection(
    pathname,
    destinations.map(({ section }) => section)
  )
  // Prefer a complete name, then a word prefix. A search for "war"
  // should open War Reports before it offers Awards.
  const matches = destinations
    .flatMap(({ workspace, section }) => {
      const page = section.label.toLowerCase()
      const group = workspace.label.toLowerCase()
      const label = `${group} ${page}`
      if (!terms.every((term) => label.includes(term))) return []
      const rank =
        page === phrase
          ? 0
          : page.startsWith(phrase) || group === phrase
            ? 1
            : terms.every(
                  (term) => label.includes(` ${term}`) || label.startsWith(term)
                )
              ? 2
              : 3
      return [{ workspace, section, rank }]
    })
    .sort((a, b) => a.rank - b.rank)

  function navigate(event: KeyboardEvent) {
    if (
      event.nativeEvent.isComposing ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey
    )
      return
    const links = Array.from(list.current?.querySelectorAll('a') ?? [])
    if (!links.length) return
    const inSearch = event.target === input.current
    if (inSearch && event.key === 'Enter') {
      event.preventDefault()
      links[0]?.click()
      return
    }
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return
    const index = links.findIndex((link) => link === event.target)
    if (!inSearch && index < 0) return
    event.preventDefault()
    const next =
      event.key === 'ArrowDown'
        ? index + 1
        : inSearch
          ? links.length - 1
          : index - 1
    const target = links[next] ?? input.current
    target?.focus()
  }

  return (
    <div className="flex min-h-0 min-w-0 flex-col" onKeyDown={navigate}>
      <RadixDialogTitle className="sr-only">Find a page</RadixDialogTitle>
      <RadixDialogDescription className="sr-only">
        Search pages and workspaces. Use the arrow keys to move and Enter to
        open a page.
      </RadixDialogDescription>
      <div className="flex shrink-0 items-center gap-3 border-b border-(--card-border) bg-(--surface-well) py-1.5 pr-14 pl-4">
        <Search aria-hidden="true" className="size-5 shrink-0" />
        <input
          ref={input}
          type="search"
          placeholder="Find a page"
          aria-label="Search pages and workspaces"
          value={query}
          onChange={(event) => {
            setQuery(event.target.value)
            if (list.current) list.current.scrollTop = 0
          }}
          className="h-11 min-w-0 flex-1 bg-transparent text-base text-primary-wh40k outline-none placeholder:text-secondary-wh40k  [&::-webkit-search-cancel-button]:hidden"
        />
        {query && (
          <button
            type="button"
            aria-label="Clear search"
            onClick={() => {
              setQuery('')
              input.current?.focus()
            }}
            className="grid size-11 shrink-0 place-items-center rounded-lg hover:bg-(--hover-bg)"
          >
            <span className="text-xs font-semibold">Clear</span>
          </button>
        )}
      </div>
      <p
        role="status"
        className="px-4 pt-3 pb-2 font-mono text-micro font-semibold uppercase tracking-[0.08em] text-secondary-wh40k"
      >
        {matches.length === 0
          ? 'No matching pages. Try a workspace name or clear the search.'
          : `${matches.length} ${matches.length === 1 ? 'page' : 'pages'}`}
      </p>
      <ul
        ref={list}
        aria-label="Pages"
        className="min-h-0 overflow-y-auto overscroll-contain px-2 pb-2"
      >
        {matches.map(({ workspace, section }) => {
          const Icon = workspace.icon
          const external = section.external
          const Link = external ? 'a' : ChromeLink
          return (
            <li key={section.href}>
              <Link
                href={
                  external
                    ? section.href
                    : getHrefWithSeason(section.href, currentSeason)
                }
                {...(external
                  ? { target: '_blank', rel: 'noopener noreferrer' }
                  : { prefetch: false })}
                aria-current={current === section ? 'page' : undefined}
                className="flex min-h-12 items-center gap-3 rounded-lg px-2.5 py-1.5 text-sm font-semibold text-primary-wh40k transition-colors hover:bg-(--hover-bg) focus-visible:bg-(--hover-bg) focus-visible:outline-2 focus-visible:-outline-offset-2 aria-[current=page]:bg-(--workspace-current-bg) aria-[current=page]:shadow-[inset_0_0_0_1px_var(--card-border)]"
              >
                <Icon className="size-4 shrink-0" aria-hidden="true" />
                <span>{section.label}</span>
                {current === section && (
                  <Check className="size-4" aria-hidden="true" />
                )}
                <span className="ml-auto text-right font-mono text-micro font-medium uppercase tracking-[0.06em] text-secondary-wh40k">
                  {workspace.label}
                </span>
                {external && (
                  <>
                    <ExternalLink
                      className="size-3.5 shrink-0"
                      aria-hidden="true"
                    />
                    <span className="sr-only">(opens in a new tab)</span>
                  </>
                )}
              </Link>
            </li>
          )
        })}
      </ul>
      <div
        aria-hidden="true"
        className="hidden shrink-0 items-center gap-4 border-t border-(--card-border) bg-(--surface-well) px-4 py-2 text-xs text-secondary-wh40k sm:flex"
      >
        <span className="inline-flex items-center gap-1.5">
          <kbd className="rounded border border-(--card-border) bg-(--card-bg) px-1.5 py-0.5 font-mono text-micro text-primary-wh40k">
            ↑ ↓
          </kbd>
          Move
        </span>
        <span className="inline-flex items-center gap-1.5">
          <kbd className="inline-flex items-center rounded border border-(--card-border) bg-(--card-bg) px-1.5 py-0.5 font-mono text-micro text-primary-wh40k">
            <CornerDownLeft className="size-3" />
          </kbd>
          Open
        </span>
        <span className="ml-auto inline-flex items-center gap-1.5">
          <kbd className="rounded border border-(--card-border) bg-(--card-bg) px-1.5 py-0.5 font-mono text-micro text-primary-wh40k">
            Esc
          </kbd>
          Close
        </span>
      </div>
    </div>
  )
}

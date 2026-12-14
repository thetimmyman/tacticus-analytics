'use client'

import { useState, useEffect, useMemo, useRef } from 'react'
import {
  ArrowRight,
  ChevronDown,
  Copy,
  Link2,
  Search,
  Activity,
  HelpCircle
} from 'lucide-react'
import { Button, Input, PageHeader, Panel } from '@tacticus/ui-kit'
import { ChromeLink as Link } from '@/app/components/navigation/ChromeLink'
import { FilterBar } from '@/app/components/ui/FilterBar'
import version from '@/version.json'
import {
  entries,
  findEntries,
  resolveCode,
  topics,
  type ReferenceEntry
} from './error-reference'

const pageSize = 12
const support = '/faq#report-a-problem'
const action =
  'inline-flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-lg border border-(--card-border) bg-(--card-bg) px-3 py-2 text-sm font-medium text-primary-wh40k hover:bg-(--hover-bg)'
const headingId = (code: string) => 'reference-' + code
function changeAnchor(code: string, push: boolean) {
  const href = location.pathname + location.search + (code ? '#' + code : '')
  if (push) history.pushState(history.state, '', href)
  else history.replaceState(history.state, '', href)
}

function ReferenceDetails({ entry }: { entry: ReferenceEntry }) {
  const [feedback, setFeedback] = useState<{ manual?: string } | null>(null)
  const sequence = useRef(0)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  useEffect(
    () => () => {
      sequence.current++
      if (timer.current) clearTimeout(timer.current)
    },
    []
  )
  async function copy(link = false) {
    const attempt = ++sequence.current
    const value = link
      ? location.origin + '/error-codes#' + entry.code
      : entry.code
    if (timer.current) clearTimeout(timer.current)
    setFeedback(null)
    try {
      await navigator.clipboard.writeText(value)
      if (attempt !== sequence.current) return
      setFeedback({})
      timer.current = setTimeout(() => setFeedback(null), 2200)
    } catch {
      if (attempt === sequence.current) setFeedback({ manual: value })
    }
  }
  return (
    <div
      role="region"
      aria-labelledby={headingId(entry.code)}
      id={'help-' + entry.code}
      className="space-y-2 border-t border-(--card-border) bg-(--bg-secondary) px-(--kit-pad) py-3"
    >
      <p className="max-w-prose text-sm leading-relaxed text-primary-wh40k">
        {entry.next}
      </p>
      <div className="flex flex-wrap items-center gap-2 text-xs text-secondary-wh40k">
        <span>{entry.topic}</span>
        {entry.number && <span>· App code {entry.number}</span>}
        {entry.status && <span>· HTTP {entry.status} by default</span>}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" onClick={() => copy()} className={action}>
          <Copy className="size-4" aria-hidden="true" />
          Copy code
        </button>
        <button type="button" onClick={() => copy(true)} className={action}>
          <Link2 className="size-4" aria-hidden="true" />
          Copy link
        </button>
        <span role="status" className="text-sm text-primary-wh40k">
          {feedback?.manual
            ? 'Could not copy. Select the text below to copy it.'
            : feedback
              ? 'Copied'
              : ''}
        </span>
      </div>
      {feedback?.manual && (
        <Input
          className="min-h-11 text-base sm:text-sm"
          aria-label="Copy manually"
          readOnly
          value={feedback.manual}
          onFocus={(e) => e.currentTarget.select()}
        />
      )}
    </div>
  )
}

function CodeRow({
  entry,
  open,
  toggle
}: {
  entry: ReferenceEntry
  open: boolean
  toggle: () => void
}) {
  return (
    <li
      className={
        'min-w-0 ' +
        (open ? 'bg-(--hover-bg) inset-ring-1 inset-ring-(--accent)' : '')
      }
    >
      <h2>
        <button
          type="button"
          className="flex min-h-11 w-full items-center gap-2 px-(--kit-pad) py-3 text-left text-primary-wh40k hover:bg-(--hover-bg) focus-visible:-outline-offset-2"
          aria-expanded={open}
          id={headingId(entry.code)}
          aria-controls={open ? 'help-' + entry.code : undefined}
          onClick={toggle}
        >
          <span className="grid min-w-0 flex-1 gap-x-4 gap-y-1 md:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)] md:items-center xl:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)_10rem]">
            <span className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
              <code className="min-w-0 text-xs font-semibold wrap-anywhere sm:text-sm">
                {entry.code}
              </code>
              {entry.number && (
                <span className="rounded-md border border-(--card-border) px-1.5 text-xs tabular-nums">
                  {entry.number}
                </span>
              )}
            </span>
            <span className="text-sm font-normal leading-snug text-primary-wh40k">
              {entry.meaning}
            </span>
            <span className="hidden text-xs font-medium text-secondary-wh40k xl:block">
              {entry.topic}
            </span>
          </span>
          <ChevronDown
            aria-hidden="true"
            className={
              'size-4 shrink-0 motion-safe:transition-transform ' +
              (open ? 'rotate-180' : '')
            }
          />
        </button>
      </h2>
      {open && <ReferenceDetails entry={entry} />}
    </li>
  )
}

export function ErrorCodeDocumentation() {
  const input = useRef<HTMLInputElement>(null)
  const [query, setQuery] = useState('')
  const [topic, setTopic] = useState('')
  const [limit, setLimit] = useState(pageSize)
  const [current, setCurrent] = useState('')
  const [pinned, setPinned] = useState('')
  const [focus, setFocus] = useState('')
  const rows = useMemo(() => {
    const found = findEntries(query, topic)
    const item = resolveCode(pinned)
    return item ? [item, ...found.filter((entry) => entry !== item)] : found
  }, [query, topic, pinned])
  useEffect(() => {
    function follow() {
      const code = resolveCode(location.hash.slice(1))?.code ?? ''
      if (code) {
        setTopic('')
        setQuery('')
        setLimit(pageSize)
      }
      setCurrent(code)
      setPinned(code)
      setFocus(code)
    }
    follow()
    window.addEventListener('hashchange', follow)
    return () => window.removeEventListener('hashchange', follow)
  }, [])
  useEffect(() => {
    if (!focus) return
    const target = document.getElementById(headingId(focus))
    if (!target) return
    target.focus({ preventScroll: true })
    target.scrollIntoView?.({ block: 'start' })
    setFocus('')
  }, [focus])
  function toggle(code: string) {
    const next = current === code ? '' : code
    changeAnchor(next, true)
    setCurrent(next)
    if (next) setFocus(next)
  }
  function filter(text: string, value: string) {
    if (location.hash) changeAnchor('', false)
    setCurrent('')
    setPinned('')
    setFocus('')
    setLimit(pageSize)
    setQuery(text)
    setTopic(value)
  }
  const matches = rows.slice(0, limit)
  const total = rows.length
  const more = total > limit
  return (
    <div className="mx-auto max-w-6xl space-y-(--kit-gap)">
      <PageHeader
        title="Error code reference"
        description="Look up a code or describe what went wrong. Open a result for the next step."
        meta={
          <span className="text-xs text-secondary-wh40k">
            v{version.version}
          </span>
        }
        actions={
          <Link href="/status" prefetch={false} className={action}>
            <Activity aria-hidden="true" className="size-4" />
            Service status
          </Link>
        }
      />
      <Panel>
        <FilterBar
          inlineSearch
          search={
            <div className="relative min-w-0 flex-1 basis-56">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-secondary-wh40k"
                aria-hidden="true"
              />
              <Input
                aria-label="Find an error"
                ref={input}
                type="search"
                autoComplete="off"
                spellCheck={false}
                value={query}
                placeholder="Code, number or HTTP status"
                className="min-h-11 min-w-0 pl-9! text-base placeholder:opacity-100! sm:text-sm"
                onChange={(e) => filter(e.target.value, topic)}
              />
            </div>
          }
          primaryFilters={
            <select
              aria-label="Topic"
              className="h-11 min-w-0 flex-1 basis-48 rounded-lg border border-(--card-border) bg-(--input-bg) pl-2 text-base text-primary-wh40k sm:max-w-56 sm:text-sm"
              value={topic}
              onChange={(e) => filter(query, e.target.value)}
            >
              <option value="">All topics</option>
              {topics.map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </select>
          }
          activeCount={Number(!!topic) + Number(!!query)}
          onReset={() => {
            filter('', '')
            input.current?.focus()
          }}
          resultCount={
            total === entries.length
              ? 'Showing ' + matches.length + ' of ' + total + ' codes'
              : total === 1
                ? '1 matching code'
                : total + ' matching codes'
          }
        />
      </Panel>
      {total ? (
        <Panel flush>
          <ul
            className="divide-y divide-(--card-border)"
            aria-label="Error codes"
          >
            {matches.map((entry) => (
              <CodeRow
                key={entry.code}
                entry={entry}
                open={entry.code === current}
                toggle={() => toggle(entry.code)}
              />
            ))}
          </ul>
          {more && (
            <div className="border-t border-(--card-border) p-2">
              <Button
                variant="ghost"
                className="min-h-11 w-full gap-2 text-sm"
                onClick={() => {
                  setLimit(limit + pageSize)
                  setFocus(rows[limit]?.code ?? '')
                }}
              >
                Show more · {total - limit} remaining
                <ChevronDown className="size-4" aria-hidden="true" />
              </Button>
            </div>
          )}
        </Panel>
      ) : (
        <Panel title="No matching codes" headingLevel={2}>
          <p className="text-sm">
            Try the code without the version number, or clear the topic filter.
          </p>
        </Panel>
      )}
      <div className="flex flex-wrap items-center justify-between gap-2 px-1">
        <p className="max-w-prose text-xs leading-relaxed text-secondary-wh40k">
          HTTP status can vary by request. When reporting a problem, include the
          code, app version and page. Leave out private details.
        </p>
        <Link className={action} href={support} prefetch={false}>
          <HelpCircle className="size-4" aria-hidden="true" />
          Report a problem
          <ArrowRight className="size-4" aria-hidden="true" />
        </Link>
      </div>
    </div>
  )
}

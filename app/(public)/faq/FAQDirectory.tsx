'use client'
import { useEffect, useRef, useState, type MouseEvent } from 'react'
import {
  ArrowRight,
  ArrowUpRight,
  Check,
  ChevronDown,
  ChevronRight,
  Link2,
  Search,
  X
} from 'lucide-react'
import { PageHeader } from '@tacticus/ui-kit'
import { ChromeLink as Link } from '@/app/components/navigation/ChromeLink'
import { topics, searchTerms, type Question, type HelpLink } from './questions'
import { useFAQ } from './useFAQ'

type Jump = (id: string) => void
function follow(event: MouseEvent<HTMLAnchorElement>, id: string, jump: Jump) {
  if (
    event.button !== 0 ||
    event.metaKey ||
    event.ctrlKey ||
    event.shiftKey ||
    event.altKey ||
    event.defaultPrevented
  )
    return
  event.preventDefault()
  jump(id)
}
function AnswerLink({ item, jump }: { item: HelpLink; jump: Jump }) {
  const { label, href, access } = item
  const style =
    'inline-flex min-h-11 min-w-11 items-center gap-1.5 rounded-lg border border-(--card-border) bg-(--card-bg) px-3 py-2 text-sm font-medium text-primary-wh40k hover:bg-(--hover-bg)'
  if (access === 'external')
    return (
      <a
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        className={style}
      >
        {label}
        <ArrowUpRight className="size-4" aria-hidden="true" />
        <span className="sr-only">(opens in a new tab)</span>
      </a>
    )
  if (href.startsWith('#'))
    return (
      <a
        href={href}
        onClick={(event) => follow(event, href.slice(1), jump)}
        className={style}
      >
        {label}
        <ArrowRight className="size-4" aria-hidden="true" />
      </a>
    )
  return (
    <Link href={href} className={style} prefetch={false}>
      {label}
      {access === 'member' && (
        <span className="text-xs text-secondary-wh40k">· Members</span>
      )}
      <ArrowRight className="size-4 shrink-0" aria-hidden="true" />
    </Link>
  )
}

function CopyAnswer({ item }: { item: Question }) {
  const [copied, setCopied] = useState(false)
  const [manual, setManual] = useState('')
  const reset = useRef<ReturnType<typeof setTimeout> | null>(null)
  useEffect(
    () => () => {
      if (reset.current) clearTimeout(reset.current)
    },
    []
  )
  async function copy() {
    const url = window.location.origin + '/faq#' + item.id
    if (reset.current) clearTimeout(reset.current)
    try {
      await navigator.clipboard.writeText(url)
      setManual('')
      setCopied(true)
      reset.current = setTimeout(() => setCopied(false), 2200)
    } catch {
      setCopied(false)
      setManual(url)
    }
  }
  const Icon = copied ? Check : Link2
  return (
    <>
      <button
        type="button"
        onClick={copy}
        aria-label={'Copy link to ' + item.question}
        className="inline-flex min-h-11 items-center gap-1.5 rounded-lg px-2 text-sm font-medium text-(--accent) hover:bg-(--hover-bg)"
      >
        <Icon className="size-4 shrink-0" aria-hidden="true" />
        <span>Copy link</span>
      </button>
      <span
        role="status"
        className={
          copied
            ? 'inline-flex items-center text-sm font-semibold text-(--success)'
            : manual
              ? 'basis-full text-sm text-secondary-wh40k'
              : 'sr-only'
        }
      >
        {copied
          ? 'Copied'
          : manual
            ? 'Couldn’t copy automatically. Select the link below to copy it.'
            : ''}
      </span>
      {manual && (
        <input
          readOnly
          aria-label="Answer link"
          className="min-h-11 w-full min-w-0 rounded-lg border border-(--card-border) bg-(--dropdown-bg-solid) px-3 text-base sm:text-sm"
          value={manual}
          onFocus={(event) => event.currentTarget.select()}
        />
      )}
    </>
  )
}

function Answer({ item, jump }: { item: Question; jump: Jump }) {
  return (
    <div className="space-y-2 px-(--kit-pad) pb-(--kit-pad) text-sm leading-relaxed wrap-anywhere text-secondary-wh40k">
      <p className="max-w-prose text-primary-wh40k">{item.answer}</p>
      {item.paragraphs?.map((text) => (
        <p key={text} className="max-w-prose">
          {text}
        </p>
      ))}
      {item.bullets && (
        <ul className="max-w-prose list-disc space-y-1 pl-5 marker:text-(--accent)">
          {item.bullets.map((text) => (
            <li key={text}>{text}</li>
          ))}
        </ul>
      )}
      {item.steps && (
        <ol className="max-w-prose list-decimal space-y-1 pl-5 marker:font-bold marker:text-(--accent)">
          {item.steps.map((text) => (
            <li key={text}>{text}</li>
          ))}
        </ol>
      )}
      <div className="flex flex-wrap items-center gap-1.5 pt-1 text-primary-wh40k">
        {item.links?.map((link) => (
          <AnswerLink key={link.href} item={link} jump={jump} />
        ))}
        <CopyAnswer item={item} />
      </div>
    </div>
  )
}

function Match({ item, query }: { item: Question; query: string }) {
  const terms = searchTerms(query).filter(
    (word) => !item.question.toLowerCase().includes(word)
  )
  if (!terms.length) return null
  const lines = [
    item.answer,
    ...(item.paragraphs ?? []),
    ...(item.bullets ?? []),
    ...(item.steps ?? [])
  ]
  for (const text of lines) {
    if (!terms.some((term) => text.toLowerCase().includes(term))) continue
    return (
      <p className="max-w-prose px-(--kit-pad) pb-3 text-sm leading-relaxed text-secondary-wh40k">
        {Array.from(
          text.matchAll(/[\p{L}\p{N}]+|[^\p{L}\p{N}]+/gu),
          ({ 0: part, index: offset }) =>
            terms.some((word) => part.toLowerCase().includes(word)) ? (
              <mark
                key={offset}
                className="rounded-sm bg-[color-mix(in_srgb,var(--accent)_18%,transparent)] font-semibold text-primary-wh40k"
              >
                {part}
              </mark>
            ) : (
              part
            )
        )}
      </p>
    )
  }
  return null
}

export default function FAQDirectory() {
  const {
    input,
    query,
    search,
    reset,
    results,
    open,
    toggle,
    toggleAll,
    all,
    count,
    jump,
    active
  } = useFAQ()
  return (
    <div className="mx-auto w-full max-w-6xl space-y-(--kit-gap) px-3 py-3 text-primary-wh40k sm:px-6 sm:py-5 lg:px-8">
      <PageHeader
        kicker="Help center"
        title="Frequently asked questions"
        actions={
          <Link
            href="/status"
            className="hidden min-h-11 items-center gap-1 rounded-lg px-2 text-sm font-semibold text-(--accent) hover:bg-(--hover-bg) sm:inline-flex"
          >
            Service status
            <ArrowRight className="size-4" aria-hidden="true" />
          </Link>
        }
      />
      <div className="grid min-w-0 items-start gap-(--kit-gap) lg:grid-cols-[15.5rem_minmax(0,1fr)] lg:gap-x-5">
        <div className="min-w-0 space-y-2 lg:col-start-2">
          <div className="relative">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 size-5 -translate-y-1/2 text-secondary-wh40k"
              aria-hidden="true"
            />
            <input
              ref={input}
              value={query}
              onChange={(event) => search(event.currentTarget.value)}
              type="search"
              autoComplete="off"
              aria-label="Search questions and answers"
              placeholder="Search all answers"
              className="min-h-12 w-full min-w-0 rounded-xl border border-(--card-border) bg-(--card-bg) pr-11 pl-10 text-base text-primary-wh40k placeholder:text-secondary-wh40k focus:border-(--accent) [&::-webkit-search-cancel-button]:hidden"
            />
            {query && (
              <button
                type="button"
                aria-label="Clear search"
                onClick={reset}
                className="absolute inset-y-0 right-0 inline-flex min-h-11 w-11 items-center justify-center rounded-lg hover:bg-(--hover-bg)"
              >
                <X className="size-4" aria-hidden="true" />
              </button>
            )}
          </div>
          <div className="flex flex-wrap items-center justify-between gap-1">
            <select
              aria-label="Jump to topic"
              value=""
              onChange={(e) => jump(e.currentTarget.value)}
              className="min-h-11 min-w-0 max-w-[11rem] flex-1 rounded-lg border border-(--card-border) bg-(--dropdown-bg-solid) px-2 text-sm [--select-arrow-space:1.5rem] [background-size:16px_16px] [background-position:right_4px_center] lg:hidden"
            >
              <option disabled value="">
                Jump to topic
              </option>
              {(results.length ? results : topics).map((topic) => (
                <option key={topic.id} value={topic.id}>
                  {topic.title}
                </option>
              ))}
            </select>
            <p
              role="status"
              aria-atomic="true"
              className={
                'text-sm text-secondary-wh40k ' +
                (query
                  ? 'max-sm:order-last max-sm:basis-full'
                  : 'max-lg:sr-only')
              }
            >
              {count} {count === 1 ? 'question' : 'questions'} in{' '}
              {results.length} {results.length === 1 ? 'topic' : 'topics'}
            </p>
            {count > 0 && (
              <button
                onClick={toggleAll}
                type="button"
                className="inline-flex min-h-11 items-center gap-1.5 rounded-lg px-2 text-sm font-semibold text-(--accent) hover:bg-(--hover-bg)"
              >
                {all ? 'Collapse all' : 'Expand all'}
                <ChevronDown
                  className={'size-4 ' + (all ? 'rotate-180' : '')}
                  aria-hidden="true"
                />
              </button>
            )}
          </div>
        </div>

        <nav
          aria-label="Help topics"
          className="sticky top-20 hidden max-h-[calc(100dvh-6rem)] min-w-0 space-y-1 overflow-y-auto overscroll-contain rounded-xl border border-(--card-border) bg-(--card-bg) p-2 lg:col-start-1 lg:row-span-2 lg:row-start-1 lg:block"
        >
          <h2 className="px-2 pt-1 pb-2 text-xs font-semibold tracking-wider text-secondary-wh40k uppercase">
            Topics
          </h2>
          {(results.length ? results : topics).map((topic) => (
            <a
              key={topic.id}
              aria-current={
                active === topic.id && !query ? 'location' : undefined
              }
              href={'#' + topic.id}
              onClick={(event) => follow(event, topic.id, jump)}
              className="flex min-h-11 items-center justify-between gap-2 rounded-lg px-2 text-sm font-medium hover:bg-(--hover-bg) aria-[current=location]:bg-(--hover-bg) aria-[current=location]:font-bold aria-[current=location]:shadow-[inset_3px_0_var(--accent)]"
            >
              {topic.title}
              <span
                aria-hidden="true"
                className="text-xs text-secondary-wh40k tabular-nums"
              >
                {topic.items.length}
              </span>
            </a>
          ))}
        </nav>

        <div className="min-w-0 space-y-5 lg:col-start-2">
          {!results.length && (
            <div className="space-y-2 rounded-xl border border-(--card-border) bg-(--card-bg) p-(--kit-pad)">
              <h2 className="text-base font-semibold">No matching questions</h2>
              <p className="text-sm text-secondary-wh40k">
                Try a shorter search like “tokens”, “sync” or “login”.
              </p>
              <div className="flex flex-wrap gap-1">
                <button
                  className="min-h-11 rounded-lg bg-(--hover-bg) px-3 text-sm font-semibold"
                  type="button"
                  onClick={reset}
                >
                  Show all questions
                </button>
                <a
                  href="#support-contact"
                  onClick={(event) => follow(event, 'support-contact', jump)}
                  className="inline-flex min-h-11 items-center gap-1 rounded-lg px-3 text-sm font-semibold text-(--accent) hover:bg-(--hover-bg)"
                >
                  Get help
                  <ChevronRight aria-hidden="true" className="size-4" />
                </a>
              </div>
            </div>
          )}
          {results.map((topic) => (
            <section
              key={topic.id}
              id={topic.id}
              tabIndex={-1}
              aria-labelledby={topic.id + '-title'}
              className="min-w-0 scroll-mt-6 space-y-2 rounded-xl focus-visible:outline-2 focus-visible:outline-offset-4"
            >
              <h2
                className="text-base font-bold tracking-tight sm:text-lg"
                id={topic.id + '-title'}
              >
                {topic.title}
              </h2>
              <div className="divide-y divide-(--card-border) rounded-xl border border-(--card-border) bg-(--card-bg)">
                {topic.items.map((item) => {
                  const expanded = open.has(item.id)
                  return (
                    <div key={item.id}>
                      <h3>
                        <button
                          type="button"
                          id={item.id}
                          onClick={() => toggle(item.id)}
                          aria-expanded={expanded}
                          aria-controls={item.id + '-answer'}
                          className="flex min-h-12 w-full scroll-mt-6 items-center justify-between gap-2 rounded-lg px-(--kit-pad) py-3 text-left text-sm font-semibold wrap-anywhere text-primary-wh40k hover:bg-(--hover-bg) aria-expanded:text-(--accent) sm:text-base"
                        >
                          {item.question}
                          <ChevronDown
                            className={
                              'size-4 shrink-0 ' +
                              (expanded ? 'rotate-180' : '')
                            }
                            aria-hidden="true"
                          />
                        </button>
                      </h3>
                      {!expanded && query && (
                        <Match item={item} query={query} />
                      )}
                      <div id={item.id + '-answer'} hidden={!expanded}>
                        <Answer item={item} jump={jump} />
                      </div>
                    </div>
                  )
                })}
              </div>
            </section>
          ))}
        </div>
      </div>
    </div>
  )
}

import type { ReactNode } from 'react'
import { ArrowLeft, ArrowUp, Link2 } from 'lucide-react'
import { ChromeLink as Link } from '@/app/components/navigation/ChromeLink'
import { PolicyContents } from './PolicyContents'

const documents = [
  ['privacy', 'Privacy'],
  ['privacy-rights', 'Your rights'],
  ['do-not-sell', 'Do not sell'],
  ['terms', 'Terms']
] as const
type DocumentKey = (typeof documents)[number][0]
type Section = { id: string; title: string; body: ReactNode }

export function PolicyReader({
  documentKey,
  title,
  date,
  updated,
  sections,
  footnote
}: {
  documentKey: DocumentKey
  title: string
  date: string
  updated: string
  sections: Section[]
  footnote?: ReactNode
}) {
  const terms = documentKey === 'terms'
  return (
    <div
      id="policy-start"
      tabIndex={-1}
      className="mx-auto w-full max-w-6xl space-y-(--kit-gap) px-3 py-3 text-primary-wh40k sm:px-6 sm:py-5 lg:px-8"
    >
      <nav
        aria-label="Policies"
        className="grid grid-cols-4 gap-0.5 border-b border-(--card-border) sm:flex sm:gap-1"
      >
        {documents.map(([path, label]) => (
          <Link
            key={path}
            aria-current={documentKey === path ? 'page' : undefined}
            href={'/' + path}
            className="inline-flex min-h-11 min-w-0 items-center justify-center rounded-t-lg border-b-2 border-transparent text-center text-xs font-semibold text-secondary-wh40k hover:bg-(--hover-bg) aria-[current=page]:border-(--accent) aria-[current=page]:bg-(--hover-bg) aria-[current=page]:text-primary-wh40k min-[400px]:text-sm sm:px-4"
          >
            {label}
          </Link>
        ))}
      </nav>
      <header className="space-y-1 py-1">
        <h1
          id="policy-title"
          className="text-balance text-2xl font-bold leading-tight tracking-tight sm:text-3xl"
        >
          {title}
        </h1>
        <p className="text-sm text-secondary-wh40k">
          Last updated: <time dateTime={date}>{updated}</time>
        </p>
      </header>
      <div className="grid min-w-0 gap-2 lg:grid-cols-[17rem_minmax(0,1fr)] lg:items-start lg:gap-6">
        <PolicyContents
          sections={sections.map(({ id, title }) => ({ id, title }))}
        />
        <article
          aria-labelledby="policy-title"
          className="min-w-0 max-w-[76ch] divide-y divide-(--card-border) wrap-anywhere [&_:is(a,button)]:scroll-mt-16 lg:[&_:is(a,button)]:scroll-mt-5"
        >
          {sections.map(({ id, title: heading, body }) => (
            <section
              key={id}
              id={id}
              aria-labelledby={id + '-title'}
              tabIndex={-1}
              className="scroll-mt-16 space-y-1.5 py-4 first:pt-0 focus-visible:rounded-lg focus-visible:outline-2 focus-visible:outline-offset-4 lg:scroll-mt-5"
            >
              <h2
                id={id + '-title'}
                className="text-lg font-bold leading-tight tracking-tight sm:text-xl"
              >
                <a
                  href={'#' + id}
                  className="group inline-flex min-h-11 items-center gap-2 rounded-md text-primary-wh40k hover:underline"
                >
                  {heading}
                  <Link2
                    className="size-4 shrink-0 text-secondary-wh40k group-hover:text-(--accent)"
                    aria-hidden="true"
                  />
                </a>
              </h2>
              <div className="space-y-3 text-base leading-relaxed">{body}</div>
            </section>
          ))}
          {footnote && <section className="py-4">{footnote}</section>}
          <div className="flex flex-wrap items-center justify-between gap-x-3 pt-2">
            {documentKey !== 'privacy' && (
              <Link
                href={terms ? '/auth/signup' : '/'}
                className="inline-flex min-h-11 items-center gap-1.5 rounded-lg text-sm font-semibold text-(--accent) hover:underline"
              >
                <ArrowLeft className="size-4" aria-hidden="true" />
                {terms ? 'Back to Sign Up' : 'Back to Home'}
              </Link>
            )}
            <a
              href="#policy-start"
              className="inline-flex min-h-11 items-center gap-1.5 rounded-lg text-sm font-semibold text-(--accent) hover:underline"
            >
              Back to top
              <ArrowUp className="size-4" aria-hidden="true" />
            </a>
          </div>
        </article>
      </div>
    </div>
  )
}

'use client'
import { useId, useState } from 'react'
import Link from 'next/link'
import { ChevronDown } from 'lucide-react'
import {
  META_ANALYSIS_GLOBAL_SCOPE_DETAIL,
  META_ANALYSIS_GLOBAL_SCOPE_NOTICE,
  META_ANALYSIS_MY_GUILD_HREF,
  META_ANALYSIS_MY_GUILD_LINK_LABEL
} from '@/app/lib/meta/meta-analysis-scope'

export function MetaAnalysisCalculationsFAQ({
  season
}: { season?: string } = {}) {
  const [open, toggle] = useState(false)
  const id = useId()
  return (
    <section className="rounded-xl border border-(--card-border) bg-(--card-bg)">
      <h2>
        <button
          type="button"
          aria-expanded={open}
          aria-controls={id}
          onClick={() => toggle(!open)}
          className="flex min-h-12 w-full items-center justify-between gap-2 rounded-xl px-(--kit-pad) text-left text-sm font-semibold hover:inset-ring-1"
        >
          How Meta Analysis Works
          <ChevronDown
            aria-hidden
            className={'size-4 shrink-0 ' + (open ? 'rotate-180' : '')}
          />
        </button>
      </h2>
      <div
        hidden={!open}
        id={id}
        className="space-y-3 border-t border-(--card-border) p-(--kit-pad) text-sm text-secondary-wh40k"
      >
        <div className="grid gap-3 md:grid-cols-2">
          {[
            [
              'Which teams qualify?',
              'Each lineup has at least 10 battles against that opponent in the selected season. The source excludes overkills and likely retreats. We show up to 50 lineups for a fight.'
            ],
            [
              'How do picks work?',
              'P90 is the damage level at or below which about 90% of hits fell. Each main boss and prime gets a pick by highest P90, then most battles. A pick with a strong top end may have a lower average than another team.'
            ],
            [
              'How stable is the damage?',
              'The coefficient of variation (CV) measures spread relative to the average. Up to 30% is high stability, over 30% through 60% is medium, and above 60% is low. A missing measure appears as a dash.'
            ],
            [
              'How do categories compare?',
              'A lineup with 30 battles has three times the weight of one with 10. Stability scores use 100 minus CV in percentage points, rounded and limited to a minimum of zero. They only include lineups with reported variation.'
            ],
            [
              'Which stages are hidden?',
              'Raid history marks stages left behind after the first pass. Include single-pass stages to bring them back. A direct link to a stage keeps it available.'
            ]
          ].map(([title, text]) => (
            <article key={title}>
              <h3 className="mb-1 font-semibold text-primary-wh40k">{title}</h3>
              <p className="leading-relaxed">{text}</p>
            </article>
          ))}
          <article>
            <h3 className="mb-1 font-semibold text-primary-wh40k">
              Whose teams are these?
            </h3>
            <p data-testid="meta-analysis-faq-scope">
              {META_ANALYSIS_GLOBAL_SCOPE_NOTICE}. On this page{' '}
              {META_ANALYSIS_GLOBAL_SCOPE_DETAIL}.
            </p>
            <Link
              href={
                META_ANALYSIS_MY_GUILD_HREF +
                (season ? '&season=' + encodeURIComponent(season) : '')
              }
              className="inline-flex min-h-11 items-center rounded-lg font-semibold text-(--accent) underline-offset-4 hover:underline"
            >
              {META_ANALYSIS_MY_GUILD_LINK_LABEL}
            </Link>
          </article>
        </div>
      </div>
    </section>
  )
}

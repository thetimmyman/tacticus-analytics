'use client'
import { useState, useRef } from 'react'
import { Button, Panel } from '@tacticus/ui-kit'
import {
  ArrowRight,
  ArrowUpRight,
  CheckCircle2,
  CalendarDays,
  FlaskConical,
  Telescope,
  Search
} from 'lucide-react'
import { FilterBar } from '@/app/components/ui/FilterBar'
import { ChromeLink as Link } from '@/app/components/navigation/ChromeLink'
import { DISCORD_INVITE_URL } from '@/app/components/navigation/config'
import { CommunityHeader, communityLayout } from '../../CommunityHeader'
import type { RoadmapItem } from './roadmap-items'

const stages = [
  {
    key: 'public',
    label: 'Public',
    title: 'Public releases',
    description: 'Access to guild tools depends on your role.',
    icon: CheckCircle2
  },
  {
    key: 'beta',
    label: 'Beta',
    title: 'Beta testing',
    description: 'Testers can try these features and share feedback.',
    icon: FlaskConical
  },
  {
    key: 'alpha',
    label: 'Alpha',
    title: 'Alpha development',
    description: 'Early versions for alpha testers. Details may change.',
    icon: Telescope
  },
  {
    key: 'coming_soon',
    label: 'Planned',
    title: 'Planned work',
    description:
      'These features are on the roadmap but are not ready for testing.',
    icon: CalendarDays
  }
] as const
type Stage = RoadmapItem['stage'] | 'all'
const links =
  'inline-flex min-h-11 items-center justify-center gap-1.5 rounded-lg text-sm font-semibold text-(--accent) hover:underline'

function RoadmapRow({ item }: { item: RoadmapItem }) {
  return (
    <article className="flex min-w-0 items-center gap-2 px-(--kit-pad) py-2.5 focus-within:bg-(--hover-bg) sm:gap-4 sm:py-3">
      <div className="min-w-0 flex-1 space-y-1 wrap-anywhere">
        <h3 className="font-semibold leading-tight tracking-tight text-primary-wh40k">
          {item.name}
        </h3>
        {item.summary && (
          <p className="max-w-prose text-sm leading-snug text-secondary-wh40k">
            {item.summary}
          </p>
        )}
        {item.note && (
          <p className="text-xs font-semibold text-secondary-wh40k">
            {item.note}
          </p>
        )}
      </div>
      {item.href && (
        <Link
          href={item.href}
          prefetch={false}
          className={
            links +
            ' shrink-0 border border-(--card-border) px-2 hover:bg-(--hover-bg) sm:px-3'
          }
        >
          Open<span className="sr-only"> {item.name}</span>
          <ArrowRight className="size-4" aria-hidden="true" />
        </Link>
      )}
    </article>
  )
}

function Releases({ items }: { items: RoadmapItem[] }) {
  const [stage, setStage] = useState<Stage>('all')
  const [query, setQuery] = useState('')
  const search = useRef<HTMLInputElement>(null)
  function reset() {
    setStage('all')
    setQuery('')
    search.current?.focus()
  }
  const tokens = query.toLowerCase().split(/\s+/).filter(Boolean)
  const matches = items
    .map((item, id) => ({ item, id }))
    .filter(({ item }) => {
      const text = [item.name, item.summary].join(' ').toLowerCase()
      return tokens.every((word) => text.includes(word))
    })
  const groups = stages.map((group) => ({
    ...group,
    rows: matches.filter(({ item }) => item.stage === group.key)
  }))
  const selected = groups.filter(
    (group) => stage === 'all' || group.key === stage
  )
  const total = selected.reduce((sum, group) => sum + group.rows.length, 0)
  const filters = [
    { key: 'all', label: 'All', rows: matches } as const,
    ...groups
  ]
  return (
    <>
      <Panel as="div">
        <div className="grid min-w-0 gap-2 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] lg:items-start lg:gap-4">
          <FilterBar
            inlineSearch
            search={
              <div className="relative min-w-0 flex-[1_1_9rem]">
                <Search
                  className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-secondary-wh40k"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  ref={search}
                  aria-label="Search roadmap"
                  placeholder="Find a feature"
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  className="min-h-11 min-w-0 w-full rounded-lg border border-(--card-border) bg-(--dropdown-bg-solid) pl-10 pr-2 text-base placeholder:text-secondary-wh40k sm:text-sm"
                />
              </div>
            }
            activeCount={Number(Boolean(query)) + Number(stage !== 'all')}
            onReset={reset}
            resultCount={
              total +
              ' of ' +
              items.length +
              (items.length === 1 ? ' feature' : ' features')
            }
          />
          <div
            role="group"
            aria-label="Release stage"
            className="grid grid-cols-5 gap-1 sm:gap-2"
          >
            {filters.map((filter) => (
              <button
                key={filter.key}
                type="button"
                aria-pressed={stage === filter.key}
                onClick={() => setStage(filter.key)}
                className={
                  'no-transition flex min-h-11 min-w-0 flex-col items-center justify-center gap-0.5 rounded-lg border py-1.5 text-xs font-semibold sm:flex-row sm:gap-2 sm:text-sm ' +
                  (stage === filter.key
                    ? 'border-[color-mix(in_srgb,var(--accent)_45%,var(--card-border))] bg-(--card-bg) text-primary-wh40k shadow-[inset_0_-2px_0_var(--accent)] hover:filter-none'
                    : 'border-(--card-border) bg-(--surface-well) text-secondary-wh40k hover:bg-(--hover-bg) hover:text-primary-wh40k')
                }
              >
                <span>{filter.label}</span>
                <span className="font-mono text-base font-bold leading-tight tabular-nums">
                  {filter.rows.length}
                </span>
              </button>
            ))}
          </div>
        </div>
      </Panel>
      {total === 0 && (
        <Panel title="No matching features" headingLevel={2}>
          <p className="text-sm text-secondary-wh40k">
            Search for a different term or choose another release stage.
          </p>
          <button className={links} type="button" onClick={reset}>
            Show all features
          </button>
        </Panel>
      )}
      {selected.map(
        ({ key, title, description, rows, icon: Icon }) =>
          rows.length > 0 && (
            <section
              key={key}
              aria-labelledby={'stage-' + key}
              className="min-w-0 space-y-2 pt-1 lg:grid lg:grid-cols-[14rem_minmax(0,1fr)] lg:items-start lg:gap-5 lg:space-y-0"
            >
              <div className="flex items-start gap-2 lg:sticky lg:top-24 lg:flex-col">
                <div className="grid size-10 shrink-0 place-items-center rounded-xl bg-[color-mix(in_srgb,var(--accent)_12%,transparent)] text-(--accent)">
                  <Icon className="size-5" aria-hidden="true" />
                </div>
                <div className="space-y-0.5">
                  <h2
                    id={'stage-' + key}
                    className="text-lg font-bold leading-tight tracking-tight"
                  >
                    {title}
                  </h2>
                  <p className="text-sm leading-snug text-secondary-wh40k">
                    {description}
                  </p>
                </div>
              </div>
              <Panel as="div" flush>
                <div className="divide-y divide-(--card-border)">
                  {rows.map(({ item, id }) => (
                    <RoadmapRow key={id} item={item} />
                  ))}
                </div>
              </Panel>
            </section>
          )
      )}
    </>
  )
}

export function Roadmap({
  items,
  isGuest = false
}: {
  items: RoadmapItem[] | null
  isGuest?: boolean
}) {
  return (
    <div className={communityLayout}>
      <CommunityHeader
        current="roadmap"
        title="Product roadmap"
        description={isGuest ? 'Sign in to open guild tools.' : undefined}
      />
      {items === null ? (
        <Panel role="alert" headingLevel={2} title="Could not load the roadmap">
          <p className="mb-2 text-sm text-secondary-wh40k">
            The release list is unavailable. Try loading this page again.
          </p>
          <Button
            type="button"
            className="min-h-11 text-sm"
            onClick={() => window.location.reload()}
          >
            Try again
          </Button>
        </Panel>
      ) : items.length === 0 ? (
        <Panel headingLevel={2} title="No features listed yet">
          <p className="text-sm text-secondary-wh40k">
            Check back for published releases and plans.
          </p>
        </Panel>
      ) : (
        <Releases items={items} />
      )}
      <div className="flex flex-wrap items-center justify-between gap-x-4 border-t border-(--card-border) pt-2 text-sm">
        <p className="text-secondary-wh40k">
          Have an idea? Share it in #app-support on Discord.
        </p>
        <div className="flex flex-wrap gap-x-4">
          {isGuest ? (
            <Link href="/onboarding" className={links}>
              Get started <ArrowRight className="size-4" aria-hidden="true" />
            </Link>
          ) : undefined}
          <a
            href={DISCORD_INVITE_URL}
            target="_blank"
            rel="noopener noreferrer"
            className={links}
          >
            Join our Discord{' '}
            <ArrowUpRight className="size-4" aria-hidden="true" />
            <span className="sr-only">(opens in a new tab)</span>
          </a>
          <Link href="/support-creator" className={links}>
            Support development
            <ArrowRight className="size-4" aria-hidden="true" />
          </Link>
        </div>
      </div>
    </div>
  )
}

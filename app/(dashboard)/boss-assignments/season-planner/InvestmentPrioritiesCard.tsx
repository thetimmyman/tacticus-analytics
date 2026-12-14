'use client'
import { useRef, useState } from 'react'
import { ChevronLeft, ChevronRight, Search, X } from 'lucide-react'
import { DataTable, type DataTableColumn } from '@tacticus/ui-kit'
import { useMediaQuery } from '@/app/lib/hooks/useMediaQuery'
import { HeroUnitPortrait } from '@/app/components/ui/HeroUnitPortrait'
import type { RosterStrategyInvestment as Investment } from './planner-types'
import { quietClass } from './plan-controls'

interface Props {
  investments: Investment[]
  labelFor: (name: string) => string
}
const PAGE_SIZE = 8

function hero(row: Investment) {
  const { active, passive } = row.currentAbilities
  return (
    <div className="flex min-w-0 items-center gap-2">
      <div aria-hidden="true">
        <HeroUnitPortrait unitName={row.heroName} />
      </div>
      <div className="min-w-0 text-sm font-bold text-primary-wh40k wrap-anywhere">
        {row.heroName}
        <span className="block text-xs font-normal text-secondary-wh40k">
          {row.currentRank}
          {row.currentRank && (active != null || passive != null)
            ? ' · '
            : null}
          {active != null || passive != null ? (
            <>
              <span className="sr-only">Active / passive </span>
              {active ?? '—'}/{passive ?? '—'}
            </>
          ) : null}
        </span>
      </div>
    </div>
  )
}
export default function InvestmentPrioritiesCard({
  investments,
  labelFor
}: Props) {
  const [query, setQuery] = useState('')
  const [page, setPage] = useState(0)
  const search = useRef<HTMLInputElement>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  const narrow = useMediaQuery('(max-width:767px)')
  if (!investments.length)
    return (
      <p className="border-t border-(--card-border) pt-3 text-sm text-secondary-wh40k">
        No urgent upgrades were found for owned heroes in this window.
      </p>
    )
  const term = query.trim().toLowerCase()
  const filtered = term
    ? investments.filter((item) =>
        [
          labelFor(item.displayName),
          item.heroName,
          item.state,
          item.currentRank,
          ...item.bossNames
        ].some((text) => text?.toLowerCase().includes(term))
      )
    : investments
  const count = filtered.length
  const lastPage = Math.max(0, Math.ceil(count / PAGE_SIZE) - 1)
  const currentPage = Math.min(page, lastPage)
  const start = currentPage * PAGE_SIZE
  const visible = filtered.slice(start, start + PAGE_SIZE)
  const go = (next: number) => {
    setPage(next)
    heading.current?.focus({ preventScroll: true })
    heading.current?.scrollIntoView?.({ block: 'start' })
  }
  const clear = () => {
    setPage(0)
    setQuery('')
    search.current?.focus()
  }
  const key = (row: Investment) =>
    [row.playerId, row.unitId || row.heroName, row.recommendation].join('-')
  const columns: DataTableColumn<Investment>[] = [
    {
      key: 'member',
      header: 'Member',
      rowHeader: true,
      sortable: false,
      className: 'wrap-anywhere',
      render: (item) => (
        <span className="font-semibold text-primary-wh40k">
          {labelFor(item.displayName)}
        </span>
      )
    },
    {
      key: 'hero',
      header: 'Hero',
      sortable: false,
      render: hero,
      className: 'min-w-36'
    },
    {
      key: 'state',
      header: 'State',
      sortable: false,
      render: (item) => item.state
    },
    {
      key: 'bosses',
      header: 'Bosses',
      sortable: false,
      render: (item) => item.bossNames.join(', ') || '—'
    },
    {
      key: 'next',
      header: 'Next investment',
      sortable: false,
      render: (item) => (
        <span className="text-primary-wh40k">{item.recommendation}</span>
      )
    }
  ]
  return (
    <section className="space-y-2 border-t border-(--card-border) pt-3">
      <div className="flex flex-wrap items-center gap-2">
        <div className="min-w-0 flex-1 basis-52">
          <h4
            ref={heading}
            tabIndex={-1}
            className="scroll-mt-4 text-sm font-bold text-primary-wh40k"
          >
            Investment priorities
          </h4>
          <p className="text-xs text-secondary-wh40k">
            Levels show active / passive abilities.
          </p>
        </div>
        <div className="relative min-w-0 flex-1 basis-60">
          <Search
            size={16}
            aria-hidden="true"
            className="pointer-events-none absolute top-3.5 left-3 text-secondary-wh40k"
          />
          <input
            ref={search}
            type="search"
            aria-label="Find a priority"
            placeholder="Member, hero or boss"
            value={query}
            onChange={(event) => {
              setQuery(event.target.value)
              setPage(0)
            }}
            className="min-h-11 w-full min-w-0 rounded-lg border border-(--card-border) bg-(--bg-primary) pr-11 pl-9 text-base text-primary-wh40k placeholder:text-secondary-wh40k sm:text-sm [&::-webkit-search-cancel-button]:hidden"
          />
          {query && (
            <button
              type="button"
              className="absolute inset-y-0 right-0 inline-grid size-11 place-items-center rounded-lg text-primary-wh40k hover:bg-(--hover-bg)"
              onClick={clear}
              aria-label="Clear search"
            >
              <X size={16} aria-hidden="true" />
            </button>
          )}
        </div>
        <div className="flex w-full items-center justify-between gap-2 @min-[44rem]/strategy:w-auto">
          <span
            className="text-xs text-secondary-wh40k tabular-nums"
            role="status"
          >
            {count > PAGE_SIZE
              ? start +
                1 +
                '–' +
                (start + visible.length) +
                ' of ' +
                count +
                (term ? ' matches' : '')
              : count + ' of ' + investments.length}
          </span>
          {lastPage > 0 && (
            <div className="flex gap-1">
              <button
                type="button"
                className={quietClass}
                onClick={() => go(currentPage - 1)}
                disabled={currentPage === 0}
                aria-label="Previous priorities"
              >
                <ChevronLeft size={16} aria-hidden="true" />
              </button>
              <button
                type="button"
                className={quietClass}
                onClick={() => go(currentPage + 1)}
                disabled={currentPage === lastPage}
                aria-label="Next priorities"
              >
                <ChevronRight size={16} aria-hidden="true" />
              </button>
            </div>
          )}
        </div>
      </div>
      {!visible.length ? (
        <div className="space-y-2 py-2">
          <p className="text-sm text-secondary-wh40k">
            No matching priorities. Try a hero from this roster.
          </p>
          <div
            role="group"
            aria-label="Suggested heroes"
            className="flex flex-wrap gap-2"
          >
            {Array.from(
              new Set(investments.map((row) => row.heroName).filter(Boolean))
            )
              .slice(0, 3)
              .map((name) => (
                <button
                  type="button"
                  key={name}
                  className={quietClass + ' max-w-full text-left wrap-anywhere'}
                  onClick={() => {
                    setPage(0)
                    setQuery(name)
                    search.current?.focus()
                  }}
                >
                  {name}
                </button>
              ))}
          </div>
        </div>
      ) : narrow ? (
        <ol className="divide-y divide-(--card-border)">
          {visible.map((row) => (
            <li
              key={key(row)}
              className="space-y-1.5 py-3 text-sm wrap-anywhere"
            >
              <p className="flex flex-wrap items-baseline justify-between gap-x-2">
                <strong className="text-primary-wh40k">
                  {labelFor(row.displayName)}
                </strong>
                <span className="text-xs text-secondary-wh40k">
                  {row.state}
                </span>
              </p>
              {hero(row)}
              <p className="text-primary-wh40k">{row.recommendation}</p>
              {row.bossNames.length > 0 && (
                <p className="text-xs text-secondary-wh40k">
                  {row.bossNames.join(' · ')}
                </p>
              )}
            </li>
          ))}
        </ol>
      ) : (
        <DataTable
          rows={visible}
          columns={columns}
          rowKey={key}
          density="compact"
          stickyFirstColumn={false}
          aria-label="Hero priorities"
        />
      )}
    </section>
  )
}

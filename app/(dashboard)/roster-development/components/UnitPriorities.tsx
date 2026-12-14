import { useState } from 'react'
import { ArrowRight, Search } from 'lucide-react'
import { Button, EmptyState, Panel } from '@tacticus/ui-kit'
import { getBossDisplayName } from '@/app/lib/resolvers/boss-identity'
import { extractBadge } from '@/app/lib/catalogs/hero-portrait-resolver'
import {
  damage,
  field,
  type RosterReport,
  type Selection
} from './roster-development-model'

export function UnitBadge({
  unit,
  icons,
  large = false
}: {
  unit: string
  icons: Record<string, string>
  large?: boolean
}) {
  const [failed, setFailed] = useState('')
  const url = icons[unit.toLowerCase()]
  return (
    <span
      aria-hidden
      className={
        'inline-grid shrink-0 place-items-center overflow-hidden rounded-lg border border-(--card-border) bg-(--bg-secondary) text-xs font-bold text-primary-wh40k ' +
        (large ? 'size-11' : 'size-8')
      }
    >
      {url && failed !== url ? (
        <img
          src={url}
          loading="lazy"
          alt=""
          className="size-full object-cover"
          onError={() => setFailed(url)}
        />
      ) : (
        extractBadge(unit) || '?'
      )}
    </span>
  )
}

export function UnitPriorities({
  report,
  owned,
  search,
  onSearch,
  onOpen
}: {
  report: RosterReport
  owned: boolean
  search: string
  onSearch: (value: string) => void
  onOpen: (selection: Selection) => void
}) {
  const units = owned ? report.development_priorities : report.gaps
  const term = search.trim().toLowerCase()
  const high = units[0]?.priority_score || 1
  const items = units
    .map((unit, index) => ({
      ...unit,
      rank: index + 1,
      mean:
        'damage_potential' in unit
          ? unit.damage_potential
          : unit.damage_boost_potential,
      bosses: unit.boss_types.map(getBossDisplayName)
    }))
    .filter(
      (item) =>
        !term ||
        [item.hero_name, ...item.bosses].some((text) =>
          text.toLowerCase().includes(term)
        )
    )
  const title = owned ? 'Owned units' : 'Missing units'
  return (
    <Panel
      headingLevel={2}
      title={title + ' · ' + units.length}
      meta={
        owned
          ? 'Owned by a member · Total and average benchmarks'
          : 'Absent from the sample · Total and average benchmarks'
      }
      flush
    >
      {units.length > 0 && (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-b border-(--card-border) px-(--kit-pad) py-2">
          <label className="relative min-w-0 flex-1 basis-48">
            <Search
              aria-hidden
              className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-secondary-wh40k"
            />
            <input
              type="search"
              value={search}
              onChange={(event) => onSearch(event.target.value)}
              aria-label="Search units or bosses"
              placeholder="Search units or bosses"
              className={field + ' w-full pl-9'}
            />
          </label>
          <span
            role="status"
            className="text-xs tabular-nums text-secondary-wh40k"
          >
            {items.length} of {units.length}
          </span>
        </div>
      )}
      {!units.length ? (
        <EmptyState
          size="sm"
          title={
            owned
              ? 'No matching units on these rosters'
              : 'Every sampled unit appears on a roster'
          }
        >
          Check coverage by boss to see which lineups belong to one member.
        </EmptyState>
      ) : !items.length ? (
        <EmptyState
          title="No units match"
          action={
            <Button
              className="min-h-11"
              variant="outline"
              onClick={() => onSearch('')}
            >
              Clear search
            </Button>
          }
        />
      ) : (
        <ol className="divide-y divide-(--card-border)">
          {items.map((row) => (
            <li key={row.hero_name}>
              <button
                data-roster-unit={row.hero_name}
                type="button"
                onClick={() => onOpen({ unit: row.hero_name })}
                className="group grid min-h-16 w-full grid-cols-[auto_auto_minmax(0,1fr)_auto] items-center gap-x-2 gap-y-1 px-(--kit-pad) py-2.5 text-left text-primary-wh40k hover:bg-(--hover-bg) focus-visible:-outline-offset-4 sm:grid-cols-[auto_auto_minmax(0,1fr)_auto_auto] sm:gap-x-3"
              >
                <span className="w-6 text-center text-xs tabular-nums text-secondary-wh40k">
                  {row.rank}
                </span>
                <UnitBadge
                  large
                  unit={row.hero_name}
                  icons={report.hero_icons}
                />
                <span className="grid min-w-0 gap-0.5 wrap-anywhere">
                  <span className="text-sm font-semibold group-hover:underline">
                    <span className="sr-only">See lineups with </span>
                    {row.hero_name}
                  </span>
                  <span className="text-xs text-secondary-wh40k">
                    {row.appears_in_meta_teams}{' '}
                    {row.appears_in_meta_teams === 1 ? 'lineup' : 'lineups'} ·{' '}
                    {row.bosses.length < 3
                      ? row.bosses.join(', ')
                      : (row.bosses.find((name) =>
                          name.toLowerCase().includes(term)
                        ) || row.bosses[0]) +
                        ' + ' +
                        (row.bosses.length - 1) +
                        ' more'}
                  </span>
                </span>
                <span className="col-span-2 col-start-3 row-start-2 flex min-w-0 flex-wrap items-baseline gap-x-1 text-xs tabular-nums text-secondary-wh40k sm:col-span-1 sm:col-start-4 sm:row-start-1 sm:grid sm:justify-items-end">
                  <span className="font-semibold text-primary-wh40k">
                    <span className="sr-only">Rank score </span>
                    {damage(row.priority_score)}
                  </span>
                  <span aria-hidden className="mx-0.5 sm:hidden">
                    ·
                  </span>
                  <span>{damage(row.mean)} avg</span>
                  <span
                    aria-hidden
                    className="mt-1 hidden h-1 w-24 overflow-hidden rounded-full bg-(--card-border) sm:block"
                  >
                    <span
                      className="block h-full rounded-full bg-(--accent)"
                      style={{
                        width: (100 * (row.priority_score ?? 0)) / high + '%'
                      }}
                    />
                  </span>
                  {row.measured_teams !== row.appears_in_meta_teams
                    ? ' (' + row.measured_teams + ' measured)'
                    : ''}
                </span>
                <ArrowRight
                  className="col-start-4 row-start-1 size-4 text-secondary-wh40k sm:col-start-5"
                  aria-hidden
                />
              </button>
            </li>
          ))}
        </ol>
      )}
    </Panel>
  )
}

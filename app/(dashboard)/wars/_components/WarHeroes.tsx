'use client'
import { useMemo, useState } from 'react'
import { useSearchParams } from 'next/navigation'
import { Search } from 'lucide-react'
import { PageHeader, Panel, Button } from '@tacticus/ui-kit'
import { FilterBar } from '@/app/components/ui/FilterBar'
import { LineupsSubnav } from '../lineups/_components/LineupsSubnav'
import { useHeroPerformance } from '../_hooks/useHeroPerformance'
import { heroKey, periods, type HeroPeriod } from './hero-results'
import { reportLimit, type Side } from './combinations'
import PerformanceTable from './PerformanceTable'
import { HeroComparison } from './HeroComparison'

function Results({ side, guildCode }: { side: Side; guildCode: string }) {
  const season = useSearchParams().get('season')
  const [period, setPeriod] = useState<HeroPeriod>(4)
  const [min, setMin] = useState(1)
  const [search, setSearch] = useState('')
  const [selected, select] = useState<string>()
  const { data, isPending, isError, isFetching, refetch } = useHeroPerformance(
    guildCode,
    side,
    period
  )
  const hero = data?.find((row) => heroKey(row) === selected)
  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase()
    return (
      data?.filter(
        (row) => row.uses >= min && row.unit.name.toLowerCase().includes(term)
      ) ?? []
    )
  }, [data, search, min])
  const reset = () => {
    setSearch('')
    setMin(1)
    setPeriod(4)
  }
  const control =
    'min-h-11 min-w-0 flex-1 basis-28 rounded-lg border border-(--card-border) bg-(--input-bg) px-2 text-sm [--select-arrow-space:1.6rem] [background-size:16px_16px] [background-position:right_4px_center] sm:flex-none'
  return (
    <>
      <Panel className="overflow-visible">
        <FilterBar
          inlineSearch
          search={
            <label className="relative min-w-0 grow basis-48">
              <Search
                className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-secondary-wh40k"
                aria-hidden
              />
              <input
                type="search"
                className="w-full min-w-0 min-h-11 rounded-lg border border-(--card-border) bg-(--input-bg) pl-9 pr-2 text-base placeholder:text-secondary-wh40k sm:text-sm"
                aria-label="Find a hero"
                placeholder="Find a hero"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </label>
          }
          primaryFilters={
            <>
              <select
                aria-label="War period"
                className={control + ' basis-36! sm:basis-40!'}
                value={period}
                onChange={(e) => {
                  const pick = periods.find(
                    (value) => value === Number(e.target.value)
                  )
                  if (pick) setPeriod(pick)
                }}
              >
                {periods.map((value) => (
                  <option key={value} value={value}>
                    {value === 1
                      ? 'Latest season'
                      : 'Last ' + value + ' seasons'}
                  </option>
                ))}
              </select>
              <select
                aria-label="Minimum uses"
                className={control}
                value={min}
                onChange={(e) => setMin(Number(e.target.value))}
              >
                {[1, 3, 5, 10, 25, 50].map((value) => (
                  <option key={value} value={value}>
                    {value === 1 ? 'Any uses' : value + '+ uses'}
                  </option>
                ))}
              </select>
            </>
          }
          activeCount={
            Number(period !== 4) + Number(min !== 1) + Number(!!search)
          }
          onReset={reset}
        />
      </Panel>
      {isPending && (
        <Panel>
          <p role="status" className="py-2 text-sm">
            Loading hero results…
          </p>
        </Panel>
      )}
      {isError && (
        <Panel>
          <div
            role="alert"
            className="flex flex-wrap items-center justify-between gap-2"
          >
            <p className="text-sm">
              {data
                ? 'Could not refresh. Showing the last results for this period.'
                : 'Could not load hero results. Your filters are still set.'}
            </p>
            <Button
              type="button"
              variant="outline"
              className="min-h-11 text-sm"
              loading={isFetching}
              loadingText="Retrying…"
              onClick={() => void refetch()}
            >
              Try again
            </Button>
          </div>
        </Panel>
      )}
      {data && (
        <>
          <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-1 text-sm">
            <p className="font-semibold tabular-nums" role="status">
              {filtered.length !== data.length ? filtered.length + ' of ' : ''}
              {data.length} {data.length === 1 ? 'hero' : 'heroes'}
              {data.length >= reportLimit ? ' · Most used' : ''}
            </p>
            <p className="text-xs text-secondary-wh40k">
              Select a hero to compare results or find lineups.
            </p>
          </div>
          {filtered.length ? (
            <div className="lg:rounded-xl lg:border lg:border-(--card-border) lg:bg-(--card-bg) lg:overflow-hidden">
              <PerformanceTable
                rows={filtered}
                side={side}
                open={(row) => select(heroKey(row))}
              />
            </div>
          ) : (
            <Panel>
              <div className="py-3 text-center">
                <h2 className="font-semibold">
                  {data.length
                    ? 'No matching heroes'
                    : 'No appearances recorded'}
                </h2>
                <p className="mt-1 text-sm text-secondary-wh40k">
                  {data.length
                    ? 'Check the name or lower the minimum uses.'
                    : 'Choose a longer period or check again after a war sync.'}
                </p>
              </div>
            </Panel>
          )}
          {hero && (
            <HeroComparison
              hero={hero}
              rows={data}
              season={season}
              period={period}
              side={side}
              close={() => select(undefined)}
            />
          )}
        </>
      )}
    </>
  )
}

export default function WarHeroes({
  title,
  side,
  guildCode
}: {
  title: string
  side: Side
  guildCode: string | null
}) {
  return (
    <div className="min-w-0 space-y-(--kit-gap) text-primary-wh40k">
      <LineupsSubnav />
      <PageHeader
        title={title}
        description={
          guildCode
            ? side === 'offense'
              ? 'Your guild’s attacks. Records show wins and losses. Scores are points earned.'
              : 'Your guild’s defense. Records show holds and breaches. Scores are points conceded.'
            : undefined
        }
      />
      {guildCode ? (
        <Results key={guildCode + side} side={side} guildCode={guildCode} />
      ) : (
        <Panel>
          <p className="text-sm">Join a guild to see war results by hero.</p>
        </Panel>
      )}
    </div>
  )
}

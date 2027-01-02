'use client'

import {
  memo,
  useCallback,
  useEffect,
  useId,
  useOptimistic,
  useRef,
  useState,
  useTransition
} from 'react'
import Link from 'next/link'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import {
  ArrowUpRight,
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Check,
  CircleAlert,
  Columns2,
  Film,
  LockKeyhole,
  Play,
  Plus,
  RefreshCw,
  Search,
  Star,
  X
} from 'lucide-react'
import { Button, PageHeader, Panel } from '@tacticus/ui-kit'
import { FilterBar } from '@/app/components/ui/FilterBar'
import { HeroUnitPortrait } from '@/app/components/ui/HeroUnitPortrait'
import { BossPortrait } from '@/app/components/ui/BossPortrait'
import { ModalShell } from '@/app/components/ui/ModalShell'
import { externalReplayHostLabel } from '@/app/lib/guild-ops/external-replay-identity'
import { useHeroCatalog } from '@/app/lib/catalogs/heroes'
import { formatNumber } from '@/app/lib/utils/number-format'
import {
  getTeamUnitDisplayName,
  sortTeamUnitNamesForDisplay
} from '@/app/lib/team-display-order'
import {
  CATALOG_SORTS,
  readReplayQuery,
  boardLabel,
  changeReplayQuery,
  resetReplayQuery,
  replayComparison,
  stageLabel,
  roleLabel,
  sourceLabel,
  type ReplayOption,
  type ReplayChange,
  type ReplayFilter,
  type CatalogSort,
  type CommunityReplay,
  type CommunityReplayFacets,
  type CommunityReplayFilters,
  type CommunityReplayPage
} from '@/app/lib/replays/community-replay-catalog-shared'

type ReplayProps = {
  result: CommunityReplayPage
  facets: CommunityReplayFacets
  filters: CommunityReplayFilters
  sort: CatalogSort
  canOpenGuide?: boolean
}

const outline =
  'inline-flex min-h-11 min-w-11 items-center justify-center gap-1.5 rounded-lg border border-(--card-border) text-sm font-semibold text-primary-wh40k hover:border-accent-wh40k hover:bg-(--hover-bg) aria-pressed:border-accent-wh40k aria-pressed:bg-(--hover-bg) disabled:opacity-55'
const inputStyle =
  'min-h-11 w-full min-w-0 rounded-lg border border-(--card-border) bg-(--input-bg) px-2 text-base text-(--input-text) sm:text-sm'
type Apply = (change: ReplayChange) => void

function Choice({
  label,
  value,
  choices,
  choose
}: {
  label: string
  value?: string | null
  choices?: ReplayOption[]
  choose: (value: string) => void
}) {
  if (!value && !choices?.length) return null
  return (
    <select
      aria-label={label}
      className={inputStyle}
      value={value || ''}
      onChange={(event) => choose(event.target.value)}
    >
      <option value="">
        All {label === 'Boss' ? 'bosses' : label.toLowerCase() + 's'}
      </option>
      {value && !choices?.some((c) => c.value === value) && (
        <option value={value}>{value}</option>
      )}
      {choices?.map((option) => (
        <option key={option.value} value={option.value}>
          {option.label || option.value} ({formatNumber(option.count)})
        </option>
      ))}
    </select>
  )
}

function appliedFilters(
  filters: CommunityReplayFilters,
  facets: CommunityReplayFacets
) {
  const labels: Array<[ReplayFilter, string, string]> = []
  if (filters.search) labels.push(['q', 'Search', filters.search])
  if (filters.boss)
    labels.push([
      'boss',
      'Boss',
      facets.bosses.find((c) => c.value === filters.boss)?.label ?? filters.boss
    ])
  if (filters.unit) labels.push(['unit', 'Unit', filters.unit])
  if (filters.board) labels.push(['board', 'Map', boardLabel(filters.board)])
  if (filters.difficulty)
    labels.push(['difficulty', 'Stage', filters.difficulty])
  if (filters.season) labels.push(['season', 'Season', filters.season])
  if (filters.role) labels.push(['role', 'Role', roleLabel(filters.role)])
  if (filters.source)
    labels.push(['source', 'Source', externalReplayHostLabel(filters.source)])
  if (filters.featuredOnly)
    labels.push(['featured', 'Featured', 'Featured only'])
  return labels
}

function ReplayFilters({
  filters,
  facets,
  sort,
  apply,
  reset
}: Pick<ReplayProps, 'filters' | 'facets' | 'sort'> & {
  apply: Apply
  reset: () => void
}) {
  const field = useRef<HTMLInputElement>(null)
  const active = appliedFilters(filters, facets)
  const secondary = active.filter(
    ([key]) => !['q', 'boss', 'unit'].includes(key)
  ).length
  const showFeatured =
    facets.featured !== 0 || filters.featuredOnly || sort === 'featured'
  const change = (updates: ReplayChange) =>
    apply({ q: field.current?.value.trim() || null, ...updates })
  function clear() {
    if (field.current) {
      field.current.value = ''
      field.current.focus()
    }
    reset()
  }
  return (
    <Panel aria-label="Find replays">
      <FilterBar
        inlineSearch
        search={
          <form
            role="search"
            aria-label="Replays"
            className="flex min-w-0 flex-1 basis-full gap-1.5 md:basis-64"
            onSubmit={(e) => {
              e.preventDefault()
              change({})
            }}
          >
            <input
              ref={field}
              type="search"
              maxLength={80}
              key={filters.search ?? ''}
              defaultValue={filters.search ?? ''}
              aria-label="Replay title or boss"
              className={inputStyle + ' flex-1'}
              placeholder="Search title or boss"
            />
            <button
              type="submit"
              className={outline + ' px-2.5'}
              aria-label="Search replays"
              title="Search replays"
            >
              <Search aria-hidden className="size-4" />
            </button>
          </form>
        }
        primaryFilters={
          <div className="grid min-w-0 flex-1 basis-full grid-cols-2 gap-2 sm:basis-64">
            <Choice
              label="Boss"
              choices={facets.bosses}
              value={filters.boss}
              choose={(boss) => change({ boss })}
            />
            <Choice
              label="Unit"
              choices={facets.units}
              value={filters.unit}
              choose={(unit) => change({ unit })}
            />
          </div>
        }
        secondaryLabel="Filters"
        secondaryFilters={
          <>
            <div className="grid min-w-0 flex-1 basis-full grid-cols-2 gap-2 sm:basis-[32rem] sm:grid-cols-[repeat(auto-fit,minmax(8rem,1fr))]">
              <Choice
                label="Map"
                value={filters.board}
                choose={(board) => change({ board })}
                choices={facets.boards?.map((c) => ({
                  ...c,
                  label: boardLabel(c.value)
                }))}
              />
              <Choice
                label="Stage"
                value={filters.difficulty}
                choose={(difficulty) => change({ difficulty })}
                choices={facets.difficulties}
              />
              <Choice
                label="Season"
                value={filters.season}
                choose={(season) => change({ season })}
                choices={facets.seasons?.map((c) => ({
                  ...c,
                  label: 'Season ' + c.value
                }))}
              />
              {(filters.source || (facets.sources?.length ?? 0) > 1) && (
                <Choice
                  label="Source"
                  value={filters.source}
                  choose={(source) => change({ source })}
                  choices={facets.sources}
                />
              )}
              {(filters.role || (facets.roles?.length ?? 0) > 1) && (
                <Choice
                  label="Role"
                  value={filters.role}
                  choose={(role) => change({ role })}
                  choices={facets.roles?.map((c) => ({
                    ...c,
                    label: roleLabel(c.value)
                  }))}
                />
              )}
            </div>
            <div className="flex flex-wrap items-center gap-x-4">
              {showFeatured && (
                <label className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-md px-1 text-sm text-primary-wh40k">
                  <input
                    type="checkbox"
                    checked={!!filters.featuredOnly}
                    onChange={(event) =>
                      change({ featured: event.target.checked ? '1' : null })
                    }
                    className="size-4 accent-(--accent)"
                  />
                  Featured only
                </label>
              )}
            </div>
            <p className="basis-full text-xs text-secondary-wh40k">
              Counts cover the full catalog you can see.
            </p>
          </>
        }
        actions={
          <select
            value={sort}
            onChange={(event) => change({ sort: event.target.value })}
            aria-label="Sort replays"
            className={inputStyle}
          >
            {Object.entries(CATALOG_SORTS)
              .filter(([id]) => showFeatured || id !== 'featured')
              .map(([id, entry]) => (
                <option value={id} key={id}>
                  {entry.label}
                </option>
              ))}
          </select>
        }
        activeSecondaryCount={secondary}
        activeCount={active.length}
        onReset={clear}
      >
        {active.length > 0 && (
          <ul
            aria-label="Active filters"
            className="flex min-w-0 flex-wrap gap-1.5"
          >
            {active.map(([key, label, value]) => (
              <li key={key} className="min-w-0">
                <button
                  type="button"
                  aria-label={'Remove ' + label.toLowerCase() + ' ' + value}
                  onClick={() => {
                    if (field.current) {
                      if (key === 'q') field.current.value = ''
                      field.current.focus({ preventScroll: true })
                    }
                    change({ [key]: null })
                  }}
                  className="inline-flex min-h-11 max-w-full items-center gap-2 rounded-lg bg-(--bg-secondary) px-2.5 text-sm text-primary-wh40k hover:inset-ring-1 hover:inset-ring-(--accent)"
                >
                  <span className="text-left wrap-anywhere">
                    {key !== 'featured' && (
                      <span className="text-secondary-wh40k">{label} · </span>
                    )}
                    {value}
                  </span>
                  <X aria-hidden className="size-4 shrink-0" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </FilterBar>
    </Panel>
  )
}

function Watch({ replay }: { replay: CommunityReplay }) {
  if (!replay.videoUrl)
    return (
      <span className="inline-flex min-h-11 items-center text-xs text-secondary-wh40k">
        No video
      </span>
    )
  return (
    <a
      href={replay.videoUrl}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={
        'Watch ' +
        replay.title +
        (replay.host ? ' on ' + externalReplayHostLabel(replay.host) : '') +
        ' (new tab)'
      }
      className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-lg border border-[color-mix(in_srgb,var(--primary)_55%,var(--card-border))] bg-(--workspace-current-bg) px-3 text-sm font-semibold text-primary-wh40k transition-colors hover:border-(--primary) hover:bg-[color-mix(in_srgb,var(--primary)_18%,transparent)] hover:filter-none"
    >
      <Play className="size-3.5 fill-current" aria-hidden />
      Watch
      <ArrowUpRight className="hidden size-3.5 @[22rem]:block" aria-hidden />
    </a>
  )
}

function Encounter({ replay }: { replay: CommunityReplay }) {
  const stage = stageLabel(replay)
  const role =
    replay.encounterRole && replay.encounterRole !== 'boss'
      ? roleLabel(replay.encounterRole)
      : ''
  const map = replay.mapId?.match(/_(\d+)$/)?.[1]
  const info = [
    stage,
    role,
    map
      ? 'Map ' + map.padStart(2, '0')
      : replay.mapId && boardLabel(replay.mapId),
    replay.season && 'S' + replay.season
  ].filter(Boolean)
  return (
    <div className="min-w-0">
      <p className="text-sm font-semibold wrap-anywhere text-primary-wh40k">
        {replay.bossName}
      </p>
      {info.length > 0 && (
        <p
          title={replay.mapId ? boardLabel(replay.mapId) : undefined}
          className="text-xs wrap-anywhere text-secondary-wh40k"
        >
          {info.join(' · ')}
        </p>
      )}
    </div>
  )
}

// An imported lineup may repeat a unit. Keep each slot without conflating
// its portrait with a different unit when the display order changes.
function slots(units: string[]) {
  const counts = new Map<string, number>()
  return units.map((unit) => {
    const occurrence = (counts.get(unit) ?? 0) + 1
    counts.set(unit, occurrence)
    return { unit, key: unit + '#' + occurrence }
  })
}

const ReplayCard = memo(function ReplayCard({
  replay,
  selected,
  full,
  choose,
  inspect,
  canOpenGuide
}: {
  replay: CommunityReplay
  selected: number
  full: boolean
  choose: (replay: CommunityReplay) => void
  inspect: (replay: CommunityReplay) => void
  canOpenGuide: boolean
}) {
  const id = useId()
  const { data: catalog } = useHeroCatalog()
  const units = sortTeamUnitNamesForDisplay(replay.units, { catalog })
  const chosen = selected >= 0
  const source = sourceLabel(replay)
  const unavailable = full && !chosen
  const showGuide = canOpenGuide && replay.href.startsWith('/boss-playbooks/')
  return (
    <article
      aria-labelledby={id}
      className={
        '@container flex min-w-0 flex-col overflow-hidden rounded-xl border bg-(--card-bg) transition-colors motion-reduce:transition-none ' +
        (chosen
          ? 'border-accent-wh40k ring-1 ring-accent-wh40k'
          : 'border-(--card-border) hover:border-accent-wh40k')
      }
    >
      <div className="flex min-w-0 flex-wrap items-center justify-between gap-2 border-b border-(--card-border) bg-linear-to-r from-[color-mix(in_srgb,var(--accent)_10%,transparent)] to-transparent p-(--kit-pad)">
        <div className="flex min-w-0 flex-1 basis-36 items-center gap-2">
          <div aria-hidden className="size-12 shrink-0">
            <BossPortrait
              bossName={replay.bossName}
              lookupName={replay.bossId ?? replay.bossName}
              size="medium"
              className="size-12!"
            />
          </div>
          <Encounter replay={replay} />
        </div>
        <div className="text-right">
          <p className="font-mono text-micro font-semibold uppercase tracking-[0.08em] text-secondary-wh40k">
            Damage
          </p>
          <p className="font-mono text-lg leading-snug font-bold tracking-tight text-primary-wh40k tabular-nums">
            {replay.damage === null ? '—' : formatNumber(replay.damage)}
          </p>
        </div>
      </div>
      <div className="flex min-w-0 flex-1 flex-col gap-2 p-(--kit-pad)">
        <div className="space-y-1">
          {(replay.isFeatured ||
            (replay.visibility && replay.visibility !== 'public')) && (
            <p className="flex flex-wrap gap-2 text-xs font-semibold text-secondary-wh40k">
              {replay.isFeatured && (
                <span className="inline-flex items-center gap-1">
                  <Star aria-hidden className="size-3.5 text-(--accent)" />
                  Featured
                </span>
              )}
              {replay.visibility && replay.visibility !== 'public' && (
                <span className="inline-flex items-center gap-1 capitalize">
                  <LockKeyhole aria-hidden className="size-3.5" />
                  {replay.visibility}
                </span>
              )}
            </p>
          )}
          <h2
            id={id}
            className="text-sm leading-snug font-medium wrap-anywhere text-primary-wh40k"
          >
            {replay.title}
          </h2>
          {source && <p className="text-xs text-secondary-wh40k">{source}</p>}
        </div>
        {units.length ? (
          <button
            type="button"
            onClick={() => inspect(replay)}
            aria-haspopup="dialog"
            aria-label={'Inspect team for ' + replay.title}
            className="group mt-auto flex min-h-11 w-full flex-wrap items-center justify-between gap-1 rounded-md text-left hover:bg-(--hover-bg)"
          >
            <span className="flex flex-wrap items-center gap-1" aria-hidden>
              {slots(units.slice(0, 6)).map(({ unit, key }) => (
                <HeroUnitPortrait
                  key={key}
                  unitName={unit}
                  className="size-8! @[22rem]:size-9!"
                />
              ))}
              {units.length > 6 && (
                <span className="text-sm text-secondary-wh40k">
                  +{units.length - 6}
                </span>
              )}
            </span>
            <span className="inline-flex min-h-8 items-center gap-1 text-xs font-semibold text-secondary-wh40k group-hover:text-primary-wh40k">
              Team
              <ArrowRight aria-hidden className="size-3.5" />
            </span>
          </button>
        ) : (
          <p className="mt-auto flex min-h-11 items-center text-sm text-secondary-wh40k">
            Lineup unavailable
          </p>
        )}
        <div className="flex flex-wrap items-center gap-1.5">
          <Watch replay={replay} />
          {showGuide && (
            <Link
              aria-label={'Playbook for ' + replay.bossName}
              prefetch={false}
              href={replay.href}
              className={outline + ' px-2'}
            >
              <BookOpen aria-hidden className="hidden size-4 @[22rem]:block" />
              Playbook
            </Link>
          )}
          <button
            type="button"
            aria-pressed={chosen}
            aria-label={
              'Compare ' +
              replay.title +
              (chosen ? ' · Pick ' + (selected === 0 ? 'A' : 'B') : '')
            }
            title={
              unavailable
                ? 'Remove a replay from the comparison first'
                : undefined
            }
            disabled={unavailable}
            onClick={(event) => {
              const control = event.currentTarget
              choose(replay)
              requestAnimationFrame(
                () =>
                  control.isConnected &&
                  control.scrollIntoView?.({ block: 'nearest' })
              )
            }}
            className={outline + ' ml-auto px-1.5 @[19rem]:px-2'}
          >
            {chosen ? (
              <Check aria-hidden className="size-4" />
            ) : (
              <Plus aria-hidden className="hidden size-4 @[19rem]:block" />
            )}
            {chosen ? 'Pick ' + (selected === 0 ? 'A' : 'B') : 'Compare'}
          </button>
        </div>
      </div>
    </article>
  )
})

function Lineups({
  entries,
  compare,
  close,
  remove,
  filter
}: {
  entries: CommunityReplay[]
  compare: boolean
  close: () => void
  remove: (row: CommunityReplay) => void
  filter: (unit: string) => void
}) {
  const id = useId()
  const { data: catalog } = useHeroCatalog()
  const [a, b] = entries
  if (!a) return null
  const difference = b ? replayComparison(a, b) : null
  const names = (team: CommunityReplay) =>
    team.units.map((unit) => getTeamUnitDisplayName(unit, catalog))
  const shared = new Set(
    b ? names(a).filter((name) => names(b).includes(name)) : []
  )
  const canCompare = b && a.units.length > 0 && b.units.length > 0
  const commonFirst = (clip: CommunityReplay) =>
    sortTeamUnitNamesForDisplay(clip.units, { catalog }).sort(
      (left, right) =>
        Number(shared.has(getTeamUnitDisplayName(right, catalog))) -
        Number(shared.has(getTeamUnitDisplayName(left, catalog)))
    )
  return (
    <ModalShell
      titleId={id}
      size={b ? 'lg' : 'md'}
      closeLabel="Close lineups"
      onClose={close}
      contentClassName="max-sm:p-3!"
    >
      <header className="space-y-1">
        <h2 className="text-lg font-bold" id={id}>
          {b ? 'Compare replays' : 'Replay team'}
        </h2>
        <p className="text-sm text-secondary-wh40k">
          {canCompare
            ? shared.size +
              ' shared unit' +
              (shared.size === 1 ? '' : 's') +
              ' · '
            : ''}
          Choose a unit to filter the catalog.
        </p>
      </header>
      {difference && (
        <p className="rounded-lg border border-(--card-border) bg-(--bg-secondary) px-3 py-2.5 text-sm font-semibold text-primary-wh40k">
          {'reason' in difference
            ? difference.reason + ' · View damage separately'
            : difference.difference === 0
              ? 'Both hits recorded the same damage.'
              : (difference.difference > 0 ? 'A' : 'B') +
                ' dealt ' +
                formatNumber(Math.abs(difference.difference)) +
                ' more damage.'}
        </p>
      )}
      <div
        className={b ? 'grid grid-cols-2 gap-x-2 gap-y-2 sm:gap-x-4' : 'grid'}
      >
        {entries.map((clip, index) => (
          <section
            key={clip.id}
            aria-label={(b ? (index ? 'B · ' : 'A · ') : '') + clip.title}
            className={
              b
                ? 'row-span-5 grid min-w-0 grid-rows-subgrid items-start'
                : 'min-w-0 space-y-2'
            }
          >
            <div className="flex flex-wrap items-center gap-2">
              <div aria-hidden className="relative">
                <BossPortrait
                  bossName={clip.bossName}
                  lookupName={clip.bossId ?? clip.bossName}
                  size="medium"
                  lazy={false}
                  className="size-12!"
                />
                {b && (
                  <span className="absolute -right-1 -bottom-1 grid size-5 place-content-center rounded-full bg-(--accent) text-xs font-bold text-on-accent-wh40k">
                    {index ? 'B' : 'A'}
                  </span>
                )}
              </div>
              {b && <span className="sr-only">Replay {index ? 'B' : 'A'}</span>}
              <Encounter replay={clip} />
            </div>
            <p className="font-bold wrap-anywhere tabular-nums">
              {clip.damage === null
                ? 'No damage recorded'
                : formatNumber(clip.damage) + ' damage'}
            </p>
            <h3 className="text-sm font-medium wrap-anywhere text-secondary-wh40k">
              {clip.title}
            </h3>
            <p className="text-xs text-secondary-wh40k">{sourceLabel(clip)}</p>
            {clip.units.length > 0 ? (
              <ul className="space-y-1">
                {slots(commonFirst(clip)).map(({ unit, key }) => {
                  const name = getTeamUnitDisplayName(unit, catalog)
                  const common = shared.has(name)
                  return (
                    <li key={key}>
                      <button
                        type="button"
                        title={'Filter by ' + name}
                        onClick={() => filter(unit)}
                        className="flex min-h-11 w-full min-w-0 items-center gap-1.5 rounded-lg border border-(--card-border) px-1.5 py-1 text-left hover:border-accent-wh40k hover:bg-(--hover-bg)"
                      >
                        <span aria-hidden>
                          <HeroUnitPortrait unitName={unit} />
                        </span>
                        <span className="min-w-0 text-sm font-semibold wrap-anywhere">
                          <span className="sr-only">Filter by </span>
                          {name}
                          {common && (
                            <span className="flex items-center gap-0.5 text-xs font-medium text-secondary-wh40k">
                              <Check aria-hidden className="size-3" /> Shared
                            </span>
                          )}
                        </span>
                      </button>
                    </li>
                  )
                })}
              </ul>
            ) : (
              <p className="text-sm text-secondary-wh40k">Lineup unavailable</p>
            )}
            <div className="flex flex-wrap gap-1.5">
              <Watch replay={clip} />
              {compare && (
                <button
                  type="button"
                  className={outline + ' px-3'}
                  aria-label={'Remove ' + clip.title}
                  onClick={() => remove(clip)}
                >
                  Remove
                </button>
              )}
            </div>
          </section>
        ))}
      </div>
    </ModalShell>
  )
}

function Paging({
  page,
  total,
  pageSize,
  apply,
  location
}: Pick<CommunityReplayPage, 'page' | 'total' | 'pageSize'> & {
  apply: Apply
  location: 'top' | 'bottom'
}) {
  const last = Math.ceil(total / Math.max(1, pageSize))
  if (last <= 1) return null
  return (
    <nav
      aria-label={'Replay pages at ' + location}
      className="inline-flex max-w-full flex-wrap items-center justify-center gap-2"
    >
      <button
        type="button"
        aria-label="Previous page"
        className={outline}
        disabled={page <= 1}
        onClick={() => apply({ page: String(page - 1) })}
      >
        <ArrowLeft className="size-4" aria-hidden />
      </button>
      <span className="text-sm font-medium text-primary-wh40k tabular-nums">
        Page {formatNumber(page)} of {formatNumber(last)}
      </span>
      <button
        type="button"
        aria-label="Next page"
        className={outline}
        disabled={page >= last}
        onClick={() => apply({ page: String(page + 1) })}
      >
        <ArrowRight className="size-4" aria-hidden />
      </button>
    </nav>
  )
}

type LibraryProps = ReplayProps & {
  query: string
  navigateAction: (query: string | null) => void
}
export function ReplayLibrary({
  result,
  facets,
  filters,
  sort,
  query,
  navigateAction,
  canOpenGuide = false
}: LibraryProps) {
  const [busy, start] = useTransition()
  const [visibleQuery, showQuery] = useOptimistic(query)
  const visible =
    visibleQuery === query
      ? { filters, sort }
      : readReplayQuery(new URLSearchParams(visibleQuery))
  const [selected, setSelected] = useState<CommunityReplay[]>([])
  const [preview, setPreview] = useState<CommunityReplay | 'compare' | null>(
    null
  )
  const heading = useRef<HTMLHeadingElement>(null)
  const moveToResults = useRef(false)
  const queue = useRef<string | null>(null)
  const { page, total, pageSize } = result
  const readable = !result.loadFailed && !result.outOfRange
  const filtered = appliedFilters(filters, facets).length > 0
  const startAt = (page - 1) * pageSize
  const count = readable
    ? formatNumber(total) + (total === 1 ? ' replay' : ' replays')
    : result.loadFailed
      ? 'Catalog unavailable'
      : 'Page unavailable'
  const entries = preview === 'compare' ? selected : preview ? [preview] : []
  const focusResults = () => {
    heading.current?.focus({ preventScroll: true })
    heading.current?.scrollIntoView?.({ block: 'start' })
  }

  useEffect(() => {
    if (busy) return
    queue.current = null
    if (moveToResults.current) {
      moveToResults.current = false
      focusResults()
    }
  }, [busy, query, result])

  function go(next: string | null, focus = false) {
    if (next === query && queue.current === null) {
      if (focus) focusResults()
      return
    }
    moveToResults.current = focus
    queue.current = next
    start(() => {
      if (next !== null) showQuery(next)
      navigateAction(next)
    })
  }
  function apply(changes: ReplayChange) {
    go(changeReplayQuery(queue.current ?? query, changes), 'page' in changes)
  }
  const choose = useCallback((clip: CommunityReplay) => {
    setSelected((list) =>
      list.some((item) => item.id === clip.id)
        ? list.filter((item) => item.id !== clip.id)
        : list.length < 2
          ? [...list, clip]
          : list
    )
  }, [])

  return (
    <div className="min-w-0 space-y-(--kit-gap) [&_:is(button,a,input,select)]:scroll-mb-20">
      <PageHeader
        title="Replays"
        meta={
          <span className="text-sm font-semibold text-secondary-wh40k tabular-nums">
            {count}
          </span>
        }
        description="Find a raid team, compare two lineups or watch a community replay."
      />
      <ReplayFilters
        facets={facets}
        filters={visible.filters}
        sort={visible.sort}
        apply={apply}
        reset={() => go(resetReplayQuery(visibleQuery))}
      />
      {facets.loadFailed && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-(--card-border) bg-(--card-bg) px-3 py-2 text-sm text-primary-wh40k"
        >
          <p>
            Filter choices are unavailable. You can still search or remove a
            filter.
          </p>
          <Button
            variant="outline"
            className="min-h-11 gap-2"
            onClick={() => go(null)}
            disabled={busy}
          >
            Retry filters
          </Button>
        </div>
      )}
      <div className="flex min-w-0 flex-wrap items-center justify-between gap-1.5">
        <h2
          ref={heading}
          tabIndex={-1}
          aria-live="polite"
          aria-atomic="true"
          className="flex min-h-8 scroll-mt-2 items-center gap-2 rounded-md text-sm font-semibold text-primary-wh40k tabular-nums"
        >
          {busy ? (
            <>
              <RefreshCw
                className="size-4 motion-safe:animate-spin"
                aria-hidden
              />
              Updating replays…
            </>
          ) : (
            <>
              <Film aria-hidden className="size-4 text-(--accent)" />
              {readable && result.replays.length
                ? formatNumber(startAt + 1) +
                  '–' +
                  formatNumber(startAt + result.replays.length) +
                  ' of ' +
                  formatNumber(total)
                : 'Replay results'}
            </>
          )}
        </h2>
        {readable && <Paging {...result} apply={apply} location="top" />}
      </div>
      <div aria-busy={busy} className="min-w-0 space-y-(--kit-gap)">
        {!readable || !result.replays.length ? (
          <Panel>
            <div
              role={result.loadFailed ? 'alert' : 'status'}
              className="flex flex-wrap items-center justify-between gap-2 py-2"
            >
              <div className="flex min-w-0 items-start gap-2">
                <CircleAlert
                  aria-hidden
                  className="mt-0.5 size-5 shrink-0 text-secondary-wh40k"
                />
                <div className="min-w-0">
                  <h3 className="font-semibold text-primary-wh40k">
                    {result.loadFailed
                      ? 'Couldn’t load replays'
                      : result.outOfRange
                        ? 'This page is no longer available'
                        : filtered
                          ? 'No matching replays'
                          : 'No replays to show'}
                  </h3>
                  <p className="mt-1 text-sm text-secondary-wh40k">
                    {result.loadFailed
                      ? 'Your filters are still in place. Try the same search again.'
                      : result.outOfRange
                        ? 'Return to the first page with the same filters.'
                        : filtered
                          ? 'Try removing a filter or searching for another boss.'
                          : 'Community replays will appear here when available.'}
                  </p>
                </div>
              </div>
              {result.loadFailed ? (
                <Button
                  className="min-h-11"
                  disabled={busy}
                  onClick={() => go(null, true)}
                >
                  Try again
                </Button>
              ) : result.outOfRange ? (
                <Button
                  className="min-h-11"
                  onClick={() => apply({ page: '1' })}
                >
                  Go to first page
                </Button>
              ) : filtered ? (
                <Button
                  className="min-h-11"
                  onClick={() => go(resetReplayQuery(query), true)}
                >
                  Clear filters
                </Button>
              ) : null}
            </div>
          </Panel>
        ) : (
          <>
            <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,20rem),1fr))] gap-(--kit-gap)">
              {result.replays.map((clip) => (
                <ReplayCard
                  key={clip.id}
                  replay={clip}
                  canOpenGuide={canOpenGuide}
                  selected={selected.findIndex((entry) => entry.id === clip.id)}
                  full={selected.length === 2}
                  choose={choose}
                  inspect={setPreview}
                />
              ))}
            </div>
            {total > pageSize && (
              <div className="flex justify-center">
                <Paging {...result} apply={apply} location="bottom" />
              </div>
            )}
          </>
        )}
      </div>
      {selected.length > 0 && (
        <aside
          aria-label="Selected replays"
          className="sticky bottom-[calc(var(--mobile-navigation-offset)+0.375rem)] z-20 mx-auto flex w-fit max-w-full items-center justify-center gap-1 rounded-xl border border-(--card-border) bg-(--dropdown-bg-solid) p-1.5 shadow-lg sm:gap-3 sm:px-3"
        >
          <span
            role="status"
            className="px-1 text-sm font-bold text-primary-wh40k tabular-nums"
          >
            {selected.length}/2
            <span className="sr-only"> replays selected</span>
          </span>
          <Button
            type="button"
            aria-haspopup="dialog"
            className="min-h-11 gap-2 px-2 text-sm"
            onClick={() => setPreview('compare')}
          >
            <Columns2 className="size-4 shrink-0" aria-hidden />
            {selected.length === 2 ? 'Compare replays' : 'View selection'}
          </Button>
          <button
            type="button"
            aria-label="Clear selection"
            title="Clear selection"
            onClick={() => {
              setSelected([])
              focusResults()
            }}
            className={outline + ' size-11 shrink-0'}
          >
            <X className="size-4" aria-hidden />
          </button>
        </aside>
      )}
      {entries.length > 0 && (
        <Lineups
          entries={entries}
          compare={preview === 'compare'}
          close={() => setPreview(null)}
          remove={(clip) => {
            setPreview(null)
            choose(clip)
            if (entries.length === 1) focusResults()
          }}
          filter={(unit) => {
            setPreview(null)
            go(changeReplayQuery(query, { unit }), true)
          }}
        />
      )}
    </div>
  )
}

export function ReplayCatalogClient(props: ReplayProps) {
  const router = useRouter()
  const pathname = usePathname()
  const query = useSearchParams().toString()
  return (
    <ReplayLibrary
      {...props}
      query={query}
      navigateAction={(next) => {
        if (next === null) router.refresh()
        else router.push(pathname + (next ? '?' + next : ''), { scroll: false })
      }}
    />
  )
}

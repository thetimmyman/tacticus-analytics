'use client'
import { useState } from 'react'
import { Panel } from '@tacticus/ui-kit'
import { Search } from 'lucide-react'
import { parseLevelString } from '@/app/lib/catalogs/rarity-set'
import { useHasMounted } from '@/app/lib/hooks/useHasMounted'
import { useDebounce } from '@/app/hooks/useDebounce'
import { PlayerLink } from '@/app/components/ui/PlayerLink'
import { BossLink } from '@/app/components/ui/BossLink'
import { lapNumbering } from './dashboard-summary/lap-numbering'
import {
  battleSearchPattern,
  type BattleLogEntry
} from '@/app/lib/utils/battle-log-helpers'
import {
  useBattleLogData,
  useBattlePage,
  type QueryModifier
} from '@/app/lib/hooks/useBattleLogData'
import {
  BattleLogControls,
  BattleLogEntryRow,
  BattleLogTable
} from './ui/BattleLogTable'

type BossBattleType = 'all' | 'battles' | 'bosses' | 'primes' | 'bombs'

const ACTIVE_FILTER_CLASS =
  'border-[color-mix(in_srgb,var(--accent)_40%,var(--card-border))] bg-(--card-bg) text-primary-wh40k shadow-[inset_0_-2px_0_var(--accent)]'

const BOSS_BATTLE_FILTERS = [
  {
    value: 'all',
    label: 'All',
    activeClassName: ACTIVE_FILTER_CLASS
  },
  {
    value: 'battles',
    label: 'Battles',
    activeClassName: ACTIVE_FILTER_CLASS
  },
  {
    value: 'bosses',
    label: 'Bosses',
    activeClassName: ACTIVE_FILTER_CLASS
  },
  {
    value: 'primes',
    label: 'Primes',
    activeClassName: ACTIVE_FILTER_CLASS
  },
  {
    value: 'bombs',
    label: 'Bombs',
    activeClassName: ACTIVE_FILTER_CLASS
  }
] as const satisfies readonly {
  value: BossBattleType
  label: string
  activeClassName: string
}[]

interface BossBattleLogProps {
  selectedGuild: string
  selectedSeason: string
  level: string
  bossName: string
  clusterCode?: string | null
  stageLoops?: number[]
  seasonLoops?: number[]
  lap?: number | null
  onLap?: (lap: number | null) => void
}

export default function BossBattleLog({
  selectedGuild,
  selectedSeason,
  level,
  bossName,
  clusterCode = null,
  stageLoops = [],
  seasonLoops = [],
  lap = null,
  onLap
}: BossBattleLogProps) {
  const hasMounted = useHasMounted()
  const [showType, setShowType] = useState<BossBattleType>('all')
  const [player, setPlayer] = useState('')
  const [pageSize, setPageSize] = useState(25)
  const search = useDebounce(player.trim(), 240)
  const typing = player.trim() !== search
  const levelInfo = parseLevelString(level)
  const label = lapNumbering(seasonLoops)
  const loop =
    lap == null ? undefined : stageLoops.find((raw) => label(raw) === lap)
  const unavailable = lap != null && loop == null
  const filters = [
    selectedGuild,
    selectedSeason,
    clusterCode,
    level,
    showType,
    search,
    lap,
    pageSize
  ]
  const { page, setPage } = useBattlePage(filters)
  const filtered = Boolean(player || lap || showType !== 'all')
  const clear = () => {
    setPlayer('')
    setShowType('all')
    setPage(0)
    if (lap != null) onLap?.(null)
  }

  const buildFilters: QueryModifier = (query) => {
    query = query.eq('Guild', selectedGuild).eq('Season', selectedSeason)
    if (levelInfo)
      query = query.eq('set', levelInfo.set).eq('rarity', levelInfo.rarity)
    if (clusterCode) query = query.eq('cluster_code', clusterCode)
    if (loop === 0) query = query.or('loopIndex.eq.0,loopIndex.is.null')
    else if (loop != null) query = query.eq('loopIndex', loop)
    if (search) query = query.ilike('displayName', battleSearchPattern(search))
    if (showType === 'battles') query = query.eq('damageType', 'Battle')
    if (showType === 'bosses')
      query = query.or('encounterId.eq.0,encounterId.is.null')
    if (showType === 'primes') query = query.gt('encounterId', 0)
    if (showType === 'bombs') query = query.eq('damageType', 'Bomb')
    return query
  }
  const {
    entries,
    loading,
    failed,
    partial,
    retry,
    totalCount,
    heroMappings,
    guildPerformancePctMap,
    clusterPerformancePctMap
  } = useBattleLogData({
    guild: selectedGuild,
    season: selectedSeason,
    page,
    pageSize,
    buildFilters,
    orderBy: [
      { column: 'loopIndex', ascending: false },
      { column: 'completedOn', ascending: false }
    ],
    enabled:
      !typing &&
      !unavailable &&
      !!(levelInfo && selectedGuild && selectedSeason),
    deps: filters
  })
  const groups = new Map<number, BattleLogEntry[]>()
  for (const entry of entries) {
    const raw = entry.loopIndex ?? 0
    const list = groups.get(raw) ?? []
    list.push(entry)
    groups.set(raw, list)
  }
  return (
    <Panel
      title={'Battle History - ' + level + (bossName ? ' ' + bossName : '')}
      meta={
        showType === 'bosses' || showType === 'primes'
          ? 'Includes attacks and bombs on this target.'
          : 'Most recent laps first. Times are local.'
      }
    >
      <div className="mb-2 space-y-2">
        <BattleLogControls
          options={BOSS_BATTLE_FILTERS}
          value={showType}
          onChange={setShowType}
          pageSize={pageSize}
          onPageSizeChange={setPageSize}
          pageSizes={[25, 50, 100]}
          filters={
            <>
              <label className="relative min-w-0 grow basis-48 max-sm:col-span-full">
                <Search
                  aria-hidden
                  className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-secondary-wh40k"
                />
                <input
                  value={player}
                  onChange={(event) => setPlayer(event.target.value)}
                  aria-label="Search battles by player"
                  type="search"
                  placeholder="Find a player"
                  className="min-h-11 w-full min-w-0 rounded-lg border border-(--card-border) bg-(--input-bg) pr-2 pl-9! text-base text-(--input-text) sm:text-sm"
                />
              </label>
              {onLap && (stageLoops.length > 1 || lap != null) && (
                <select
                  aria-label="Filter battle history by lap"
                  value={lap ?? ''}
                  onChange={(event) =>
                    onLap(
                      event.target.value ? Number(event.target.value) : null
                    )
                  }
                  className="min-h-11 min-w-0 rounded-lg border border-(--card-border) bg-(--dropdown-bg-solid) pl-3 text-base text-primary-wh40k sm:text-sm"
                >
                  <option value="">All laps</option>
                  {unavailable && <option value={lap!}>Lap {lap}</option>}
                  {stageLoops.map((raw) => (
                    <option key={raw} value={label(raw)}>
                      Lap {label(raw)}
                    </option>
                  ))}
                </select>
              )}
            </>
          }
        />
        {filtered && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-(--hover-bg) px-2 text-xs text-secondary-wh40k">
            <span className="min-w-0 grow basis-28 wrap-anywhere">
              {[
                lap != null ? 'Lap ' + lap : null,
                showType !== 'all'
                  ? BOSS_BATTLE_FILTERS.find(
                      (option) => option.value === showType
                    )?.label
                  : null,
                player.trim() ? '“' + player.trim() + '”' : null
              ]
                .filter(Boolean)
                .join(' · ')}
            </span>
            <button
              type="button"
              className="min-h-11 px-2 font-semibold text-primary-wh40k underline underline-offset-2"
              onClick={clear}
            >
              Clear filters
            </button>
          </div>
        )}
      </div>
      <BattleLogTable
        loading={!unavailable && Boolean(levelInfo) && loading}
        onRetry={failed ? retry : undefined}
        onRetryDetails={partial ? retry : undefined}
        isEmpty={!entries.length}
        loadingMessage="Loading battle history..."
        emptyTitle={
          unavailable
            ? 'No recorded battles on lap ' + lap
            : filtered
              ? 'No matching battles'
              : 'No battle records found'
        }
        emptyDescription={
          filtered
            ? 'Clear the filters to see all attacks on this stage.'
            : 'Select another stage or season.'
        }
        page={page}
        setPage={setPage}
        pageSize={pageSize}
        totalCount={totalCount}
      >
        <div className="space-y-3">
          {[...groups]
            .sort(([a], [b]) => b - a)
            .map(([raw, items]) => (
              <section key={raw} className="space-y-1.5">
                <h4 className="sticky top-0 z-10 flex items-center justify-between rounded-lg border border-(--card-border) bg-(--dropdown-bg-solid) px-3 py-2 text-sm font-semibold text-primary-wh40k">
                  Lap {label(raw)}
                  <span className="text-xs font-medium text-secondary-wh40k">
                    {items.length} {items.length === 1 ? 'entry' : 'entries'} on
                    this page
                  </span>
                </h4>
                {items.map((entry) => {
                  const isPrime = (entry.encounterId ?? 0) > 0
                  const target = isPrime
                    ? entry.Name || 'Prime ' + entry.encounterId
                    : bossName || entry.Name || 'Main boss'
                  const name = entry.displayName ? (
                    <PlayerLink
                      playerName={entry.displayName}
                      season={selectedSeason}
                      guild={selectedGuild}
                      className="inline-flex min-w-0 items-center text-sm font-semibold wrap-anywhere text-primary-wh40k [&:is(a)]:min-h-11 [&:is(a)]:min-w-11 [&:is(a)]:underline [&:is(a)]:underline-offset-2"
                    >
                      {entry.displayName}
                    </PlayerLink>
                  ) : (
                    <span className="text-sm text-secondary-wh40k">
                      Unnamed player
                    </span>
                  )
                  const encounter = (
                    <BossLink
                      bossName={target}
                      season={selectedSeason}
                      showPortrait
                      portraitVariant="portrait"
                      className="min-w-0 text-xs wrap-anywhere text-secondary-wh40k"
                    >
                      <span className="block">
                        {isPrime ? 'Prime ' + entry.encounterId : 'Main boss'}
                      </span>
                      <span className="font-medium text-primary-wh40k">
                        {target}
                      </span>
                    </BossLink>
                  )
                  return (
                    <BattleLogEntryRow
                      key={entry.id}
                      entry={entry}
                      heroMappings={heroMappings}
                      guildPerformancePctMap={guildPerformancePctMap}
                      clusterPerformancePctMap={clusterPerformancePctMap}
                      clusterCode={clusterCode}
                      hasMounted={hasMounted}
                      desktopPrimary={name}
                      desktopSecondary={encounter}
                      mobileIdentity={
                        <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
                          {name}
                          {encounter}
                        </div>
                      }
                    />
                  )
                })}
              </section>
            ))}
        </div>
      </BattleLogTable>
    </Panel>
  )
}

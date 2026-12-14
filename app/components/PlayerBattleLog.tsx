'use client'

import { useState } from 'react'
import { PlayerLink } from '@/app/components/ui/PlayerLink'
import { BossLink } from '@/app/components/ui/BossLink'
import { useClusterContext } from '@/app/hooks/useClusterContext'
import {
  battleSearchPattern,
  getBossLevel
} from '@/app/lib/utils/battle-log-helpers'
import { useHasMounted } from '@/app/lib/hooks/useHasMounted'
import {
  useBattleLogData,
  useBattlePage,
  type QueryModifier
} from '@/app/lib/hooks/useBattleLogData'
import {
  BattleLogControls,
  BattleLogEntryRow,
  BattleLogTable
} from '@/app/components/ui/BattleLogTable'
import { formatGuildDisplayLabel } from '@/app/lib/format/guild'

type PlayerBattleType = 'all' | 'battles' | 'bombs'

const ACTIVE_FILTER_CLASS =
  'border-[color-mix(in_srgb,var(--accent)_40%,var(--card-border))] bg-(--card-bg) text-primary-wh40k shadow-[inset_0_-2px_0_var(--accent)]'

const PLAYER_BATTLE_FILTERS = [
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
    value: 'bombs',
    label: 'Bombs',
    activeClassName: ACTIVE_FILTER_CLASS
  }
] as const satisfies readonly {
  value: PlayerBattleType
  label: string
  activeClassName: string
}[]

interface PlayerBattleLogProps {
  selectedGuild?: string
  selectedSeason?: string
  playerName?: string
  guild?: string
  season?: string
  showAllGuilds?: boolean
  bossFilter?: string
  bombsOnly?: boolean
  guildLabels?: Record<string, string>
}

export default function PlayerBattleLog({
  selectedGuild,
  selectedSeason,
  playerName,
  guild,
  season,
  showAllGuilds = false,
  bossFilter,
  bombsOnly = false,
  guildLabels
}: PlayerBattleLogProps) {
  const renderGuildTag = (code: string): string =>
    guildLabels?.[code] ?? formatGuildDisplayLabel(null, code)
  const hasMounted = useHasMounted()
  const { clusterCode, isLoading: isClusterLoading } = useClusterContext()
  const [filter, setShowType] = useState<PlayerBattleType>('all')
  const showType = bombsOnly ? 'bombs' : filter
  const [searchTerm, setSearchTerm] = useState('')
  const [pageSize, setPageSize] = useState(20)

  const actualGuild = guild || selectedGuild
  const actualSeason = season || selectedSeason
  const { page, setPage } = useBattlePage([
    actualGuild,
    actualSeason,
    playerName,
    showType,
    showAllGuilds,
    bossFilter,
    bombsOnly,
    searchTerm,
    pageSize,
    clusterCode
  ])

  const buildFilters: QueryModifier = (query) => {
    if (!showAllGuilds && actualGuild) query = query.eq('Guild', actualGuild)
    if (clusterCode) query = query.eq('cluster_code', clusterCode)
    if (actualSeason) query = query.eq('Season', actualSeason)
    if (playerName) query = query.eq('displayName', playerName)
    if (bossFilter) query = query.eq('Name', bossFilter)
    if (searchTerm.trim())
      query = query.ilike('Name', battleSearchPattern(searchTerm.trim()))
    if (showType === 'battles') {
      query = query.eq('damageType', 'Battle')
    } else if (showType === 'bombs') {
      query = query.eq('damageType', 'Bomb')
    }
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
    guild: showAllGuilds ? null : (actualGuild ?? null),
    season: actualSeason ?? null,
    page,
    pageSize,
    selectColumns:
      'id, displayName, Name, damageDealt, damageType, tier, set, rarity, encounterId, loopIndex, completedOn, remainingHp, maxHp, heroDetails, machineOfWarDetails, Guild, Season',
    orderBy: [{ column: 'completedOn', ascending: false }],
    buildFilters,
    enabled: !!(
      (showAllGuilds || actualGuild) &&
      (actualSeason || showAllGuilds) &&
      !isClusterLoading
    ),
    deps: [
      showType,
      showAllGuilds,
      bossFilter,
      bombsOnly,
      clusterCode,
      isClusterLoading,
      searchTerm,
      playerName
    ]
  })

  return (
    <div className="min-w-0 rounded-xl border border-(--card-border) bg-(--card-bg) p-(--kit-pad)">
      <div className="mb-3 sm:mb-4">
        <h3 className="text-base font-semibold wrap-anywhere text-primary-wh40k mb-2">
          {showAllGuilds || !playerName
            ? 'Complete Battle Log'
            : `${playerName || 'Player'}'s Battle Log`}
        </h3>
        <div className="mb-3">
          <input
            type="search"
            aria-label="Search boss names"
            placeholder="Search boss names..."
            value={searchTerm}
            onChange={(event) => setSearchTerm(event.target.value)}
            className="min-h-11 w-full rounded-lg border border-(--card-border) bg-(--card-bg) px-4 py-2 text-primary-wh40k placeholder-(--text-secondary) focus:border-primary-wh40k focus:outline-hidden"
          />
        </div>
        <BattleLogControls
          options={
            bombsOnly
              ? PLAYER_BATTLE_FILTERS.filter(({ value }) => value === 'bombs')
              : PLAYER_BATTLE_FILTERS
          }
          value={showType}
          onChange={setShowType}
          pageSize={pageSize}
          onPageSizeChange={(next) => {
            setPage(0)
            setPageSize(next)
          }}
          pageSizes={[20, 50, 100]}
        />
      </div>

      <BattleLogTable
        onRetry={failed ? retry : undefined}
        onRetryDetails={partial ? retry : undefined}
        loading={loading}
        isEmpty={entries.length === 0}
        emptyTitle="No records match your search"
        emptyDescription=""
        page={page}
        setPage={setPage}
        pageSize={pageSize}
        totalCount={totalCount}
        // The full player report uses page scrolling.
        maxHeight="none"
      >
        {entries.map((entry) => (
          <BattleLogEntryRow
            key={entry.id}
            entry={entry}
            heroMappings={heroMappings}
            guildPerformancePctMap={guildPerformancePctMap}
            clusterPerformancePctMap={clusterPerformancePctMap}
            clusterCode={clusterCode}
            hasMounted={hasMounted}
            desktopGridClassName={
              playerName
                ? 'grid-cols-[36px_0px_minmax(10rem,1.5fr)_7rem_minmax(8.125rem,1.5fr)_5.5rem_4rem_4rem_5.5rem_6.5rem]'
                : undefined
            }
            desktopPrimary={
              <div className="min-w-0 truncate">
                {!playerName && (
                  <>
                    {showAllGuilds && entry.Guild && (
                      <div className="truncate text-xs text-secondary-wh40k">
                        {renderGuildTag(entry.Guild)}
                      </div>
                    )}
                    <PlayerLink
                      playerName={entry.displayName ?? ''}
                      season={entry.Season ?? actualSeason ?? undefined}
                      guild={entry.Guild ?? actualGuild ?? undefined}
                      className="inline-flex min-h-11 min-w-11 items-center text-primary-wh40k wrap-anywhere [&:is(a)]:underline [&:is(a)]:underline-offset-2"
                    />
                  </>
                )}
              </div>
            }
            desktopSecondary={
              <div className="flex min-w-0 items-center gap-1 overflow-hidden text-secondary-wh40k">
                <span className="shrink-0">{getBossLevel(entry)}</span>
                <BossLink
                  bossName={entry.Name ?? ''}
                  level={
                    entry.set != null && entry.rarity
                      ? getBossLevel(entry)
                      : undefined
                  }
                  prime={Boolean(entry.encounterId)}
                  guild={entry.Guild ?? actualGuild ?? undefined}
                  season={entry.Season ?? actualSeason ?? undefined}
                  showPortrait
                  className="min-h-11 min-w-0 inline-flex items-center truncate text-primary-wh40k [&_span]:min-w-0 [&_span]:truncate"
                />
              </div>
            }
            mobileIdentity={
              <div className="flex min-w-0 flex-wrap items-center gap-x-2 text-sm">
                <div className="flex min-w-0 flex-1 items-center gap-1 overflow-hidden text-secondary-wh40k">
                  <span className="shrink-0">{getBossLevel(entry)}</span>
                  <BossLink
                    bossName={entry.Name ?? ''}
                    level={
                      entry.set != null && entry.rarity
                        ? getBossLevel(entry)
                        : undefined
                    }
                    prime={Boolean(entry.encounterId)}
                    guild={entry.Guild ?? actualGuild ?? undefined}
                    season={entry.Season ?? actualSeason ?? undefined}
                    showPortrait
                    className="min-h-11 min-w-0 inline-flex items-center truncate text-primary-wh40k [&_span]:min-w-0 [&_span]:truncate"
                  />
                </div>
                {!playerName && (
                  <div className="flex min-w-0 max-w-full flex-wrap items-center gap-x-2 text-xs wrap-anywhere">
                    {showAllGuilds && entry.Guild && (
                      <span className="font-bold text-(--primary)">
                        [{renderGuildTag(entry.Guild)}]
                      </span>
                    )}
                    <span className="text-primary-wh40k">
                      <PlayerLink
                        playerName={entry.displayName ?? ''}
                        season={entry.Season ?? actualSeason ?? undefined}
                        guild={entry.Guild ?? actualGuild ?? undefined}
                        className="inline-flex min-h-11 min-w-11 items-center text-primary-wh40k wrap-anywhere [&:is(a)]:underline [&:is(a)]:underline-offset-2"
                      >
                        {entry.displayName}
                      </PlayerLink>
                    </span>
                  </div>
                )}
              </div>
            }
          />
        ))}
      </BattleLogTable>
    </div>
  )
}

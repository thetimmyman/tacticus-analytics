'use client'

import { FilterBar } from '@/app/components/ui/FilterBar'
import { Panel, SegmentedToggle } from '@tacticus/ui-kit'
import { guildRosterQuery } from '@/app/lib/data/guild-roster'

import { useState, useEffect } from 'react'
import { useHasMounted } from '@/app/lib/hooks/useHasMounted'
import { dbClient } from '@/app/lib/db/client'
import { PlayerLink } from '@/app/components/ui/PlayerLink'
import { BossLink } from '@/app/components/ui/BossLink'
import {
  buildAvatarFrameMap,
  resolveAvatarIconUrl,
  type AvatarFrame
} from '@/app/lib/utils/avatar'
import {
  getRarityPrefix,
  normalizeRarity
} from '@tacticus/app-core/rarity-utils'
import { createComponentLogger } from '@/app/lib/logging/client'
import {
  getBossLevel,
  playerOrBossPattern,
  type BattleLogEntry
} from '@/app/lib/utils/battle-log-helpers'
import {
  useBattleLogData,
  useBattlePage,
  type QueryModifier
} from '@/app/lib/hooks/useBattleLogData'
import {
  BattleLogEntryRow,
  BattleLogTable
} from '@/app/components/ui/BattleLogTable'

const logger = createComponentLogger('components.BattleLog')

interface PlayerAvatarMapping {
  display_name: string
  avatar_unit_id: string | null
}

interface BattleLogProps {
  selectedGuild: string
  selectedSeason: string
  seasonLap?: (raw: number) => number
}

export default function BattleLog({
  selectedGuild,
  selectedSeason,
  seasonLap
}: BattleLogProps) {
  const hasMounted = useHasMounted()

  const [showType, setShowType] = useState<
    'all' | 'bosses' | 'prime1' | 'prime2' | 'bombs'
  >('all')
  const [avatars, setAvatars] = useState<{
    guild: string
    map: Map<string, string>
  }>()
  const [clusterCode, setClusterCode] = useState<string | null>(null)
  const [searchTerm, setSearchTerm] = useState('')
  const [damageFilter, setDamageFilter] = useState<
    'all' | 'high' | 'medium' | 'low'
  >('all')
  const [killingBlowsOnly, setKillingBlowsOnly] = useState(false)
  const [pageSize, setPageSize] = useState(15)

  const { page, setPage } = useBattlePage([
    selectedGuild,
    selectedSeason,
    showType,
    searchTerm,
    damageFilter,
    killingBlowsOnly,
    pageSize
  ])

  useEffect(() => {
    let cancelled = false
    const fetch = async () => {
      if (!selectedGuild) {
        setClusterCode(null)
        return
      }
      try {
        // Uncached on purpose: GuildConfigService would pull its server cache into the bundle.
        const supabase = dbClient()
        const { data: guildConfig } = await supabase
          .from('guild_config')
          .select('cluster_code')
          .eq('guild_code', selectedGuild)
          .single()
        if (!cancelled) setClusterCode(guildConfig?.cluster_code || null)
      } catch (error) {
        if (!cancelled) {
          logger.error({ error }, 'Error getting cluster context')
          setClusterCode(null)
        }
      }
    }
    fetch()
    return () => {
      cancelled = true
    }
  }, [selectedGuild])

  const buildFilters: QueryModifier = (query) => {
    query = query.eq('Guild', selectedGuild).eq('Season', selectedSeason)
    if (showType === 'bosses')
      query = query.in('damageType', ['Battle', 'Bomb']).eq('encounterId', 0)
    else if (showType === 'prime1')
      query = query.in('damageType', ['Battle', 'Bomb']).eq('encounterId', 1)
    else if (showType === 'prime2')
      query = query.in('damageType', ['Battle', 'Bomb']).eq('encounterId', 2)
    else if (showType === 'bombs') query = query.eq('damageType', 'Bomb')
    if (searchTerm.trim())
      query = query.or(playerOrBossPattern(searchTerm.trim()))
    if (damageFilter === 'high') query = query.gte('damageDealt', 10000000)
    else if (damageFilter === 'medium')
      query = query.gte('damageDealt', 5000000).lt('damageDealt', 10000000)
    else if (damageFilter === 'low') query = query.lt('damageDealt', 5000000)
    if (killingBlowsOnly) query = query.eq('remainingHp', 0)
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
    orderBy: [
      { column: 'completedOn', ascending: false },
      { column: 'loopIndex', ascending: false },
      { column: 'set', ascending: false }
    ],
    buildFilters,
    enabled: !!(selectedGuild && selectedSeason),
    deps: [showType, searchTerm, damageFilter, killingBlowsOnly]
  })

  const visibleNames = JSON.stringify([
    ...new Set(
      entries.flatMap((entry) => (entry.displayName ? [entry.displayName] : []))
    )
  ])
  useEffect(() => {
    let cancelled = false
    const fetchAvatars = async () => {
      const playerNames = JSON.parse(visibleNames) as string[]
      if (playerNames.length === 0) return

      try {
        const supabase = dbClient()
        const { data: playerMappings } = await guildRosterQuery(
          supabase,
          selectedGuild,
          'display_name, avatar_unit_id'
        ).in('display_name', playerNames)

        const { data: avatarFrames } = await supabase
          .from('player_avatar_frames')
          .select('avatar_id, icon_url')

        if (cancelled) return

        const frameMap = buildAvatarFrameMap(
          (avatarFrames as AvatarFrame[] | null) ?? []
        )

        const newMap = new Map<string, string>()
        playerMappings?.forEach((pm: PlayerAvatarMapping) => {
          if (pm.display_name) {
            const url = resolveAvatarIconUrl(pm.avatar_unit_id, frameMap)
            if (url) newMap.set(pm.display_name, url)
          }
        })
        setAvatars({ guild: selectedGuild, map: newMap })
      } catch (error) {
        logger.error({ error }, 'Error fetching player avatars')
      }
    }
    fetchAvatars()
    return () => {
      cancelled = true
    }
  }, [visibleNames, selectedGuild])

  const renderPlayerAvatar = (entry: BattleLogEntry) => {
    const name = entry.displayName || 'Unknown'
    const avatar =
      avatars?.guild === selectedGuild ? avatars.map.get(name) : undefined
    return (
      <span
        aria-hidden
        className="relative inline-grid size-7 shrink-0 place-items-center overflow-hidden rounded-full border border-(--card-border) bg-(--bg-secondary) text-xs font-semibold text-primary-wh40k"
      >
        {name
          .trim()
          .split(/\s+/u)
          .slice(0, 2)
          .map((word) => Array.from(word)[0])
          .join('')
          .toUpperCase()}
        {avatar && (
          <img
            key={avatar}
            className="absolute inset-0 size-full rounded-full object-cover"
            alt=""
            src={avatar}
            loading="lazy"
            onError={(event) => {
              event.currentTarget.hidden = true
            }}
          />
        )}
      </span>
    )
  }

  const renderBossName = (entry: BattleLogEntry) => (
    <>
      <span className="shrink-0">{getBossLevel(entry)}</span>
      <BossLink
        bossName={entry.Name ?? ''}
        level={
          entry.set != null && entry.rarity ? getBossLevel(entry) : undefined
        }
        prime={Boolean(entry.encounterId)}
        season={selectedSeason}
        guild={selectedGuild}
        className="inline-flex min-h-11 min-w-11 items-center font-medium wrap-anywhere text-(--primary) [&:is(a)]:underline [&:is(a)]:underline-offset-2"
      >
        <span className="min-w-0 wrap-anywhere">
          {entry.Name || 'Unknown target'}
        </span>
      </BossLink>
    </>
  )

  const renderPlayerName = (entry: BattleLogEntry) => (
    <span className="min-w-0 font-medium text-primary-wh40k">
      <PlayerLink
        className="inline-flex max-w-full min-h-11 min-w-11 items-center wrap-anywhere [&:is(a)]:underline [&:is(a)]:underline-offset-2"
        playerName={entry.displayName || 'Unknown'}
        guild={selectedGuild}
        season={selectedSeason}
      >
        {entry.displayName}
      </PlayerLink>
    </span>
  )

  const groupedEntries = entries.reduce(
    (acc, entry) => {
      const set = entry.set ?? 0
      const rarity = entry.rarity || 'Unknown'
      const encounterId = entry.encounterId || 0
      const key = `${entry.loopIndex}-${set}-${rarity}-${encounterId}`
      if (!acc[key])
        acc[key] = {
          loopIndex: entry.loopIndex ?? 0,
          set,
          rarity,
          encounterId,
          entries: []
        }
      acc[key].entries.push(entry)
      return acc
    },
    {} as Record<
      string,
      {
        loopIndex: number
        set: number
        rarity: string
        encounterId: number
        entries: BattleLogEntry[]
      }
    >
  )

  Object.values(groupedEntries).forEach((group) => {
    group.entries.sort(
      (a, b) =>
        new Date(b.completedOn || 0).getTime() -
        new Date(a.completedOn || 0).getTime()
    )
  })

  const sortedGroups = Object.values(groupedEntries).sort((a, b) => {
    const aLatest = a.entries[0]
      ? new Date(a.entries[0].completedOn || 0).getTime()
      : 0
    const bLatest = b.entries[0]
      ? new Date(b.entries[0].completedOn || 0).getTime()
      : 0
    return bLatest - aLatest
  })

  const displayLap = seasonLap ?? ((index: number) => index + 1)
  const filtered = !!(
    searchTerm ||
    showType !== 'all' ||
    damageFilter !== 'all' ||
    killingBlowsOnly
  )
  const clear = () => {
    setSearchTerm('')
    setShowType('all')
    setDamageFilter('all')
    setKillingBlowsOnly(false)
    setPage(0)
  }
  return (
    <Panel
      title="Battle Log"
      headingLevel={2}
      meta={'Season ' + selectedSeason}
    >
      <FilterBar
        inlineSearch
        search={
          <input
            type="search"
            aria-label="Search player or boss"
            placeholder="Search player or boss"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="min-h-11 min-w-0 flex-1 rounded-lg border border-(--card-border) bg-(--card-bg) px-3 text-sm text-primary-wh40k placeholder-(--text-secondary) sm:min-w-44"
          />
        }
        secondaryLabel="Filters"
        secondaryInlineOnWide
        secondaryFilters={
          <div className="grid min-w-0 grow grid-cols-[1.1fr_1fr] gap-1.5 sm:contents">
            <select
              aria-label="Damage dealt"
              value={damageFilter}
              onChange={(e) =>
                setDamageFilter(e.target.value as typeof damageFilter)
              }
              className="min-h-11 min-w-0 rounded-lg border border-(--card-border) bg-(--dropdown-bg-solid) px-2 text-xs text-primary-wh40k sm:text-sm"
            >
              <option value="all">All damage</option>
              <option value="high">10M or more</option>
              <option value="medium">5M to &lt;10M</option>
              <option value="low">Under 5M</option>
            </select>

            <select
              aria-label="Battles per page"
              value={pageSize}
              onChange={(e) => setPageSize(Number(e.target.value))}
              className="min-h-11 min-w-0 rounded-lg border border-(--card-border) bg-(--dropdown-bg-solid) px-2 text-xs text-primary-wh40k sm:text-sm"
            >
              <option value="15">15 per page</option>
              <option value="25">25 per page</option>
              <option value="50">50 per page</option>
              <option value="100">100 per page</option>
            </select>
            <label className="order-last col-span-full flex min-h-11 items-center gap-2 px-3 bg-(--card-bg) border border-(--card-border) rounded-lg cursor-pointer hover:bg-[color-mix(in_srgb,var(--primary)_10%,transparent)]">
              <input
                type="checkbox"
                checked={killingBlowsOnly}
                onChange={(e) => setKillingBlowsOnly(e.target.checked)}
                className="size-4 accent-(--primary)"
              />
              <span className="text-xs sm:text-sm text-primary-wh40k">
                Killing blows only
              </span>
            </label>
          </div>
        }
        activeSecondaryCount={
          Number(damageFilter !== 'all') + Number(killingBlowsOnly)
        }
        activeCount={Number(filtered)}
        onReset={clear}
      >
        <SegmentedToggle<typeof showType>
          className="mb-2"
          label="Battle type"
          options={[
            { value: 'all', label: 'All' },
            { value: 'bosses', label: 'Bosses' },
            { value: 'prime1', label: 'Prime 1' },
            { value: 'prime2', label: 'Prime 2' },
            { value: 'bombs', label: 'Bombs' }
          ]}
          value={showType}
          onChange={setShowType}
        />
      </FilterBar>
      <BattleLogTable
        onRetry={failed ? retry : undefined}
        onRetryDetails={partial ? retry : undefined}
        page={page}
        setPage={setPage}
        pageSize={pageSize}
        totalCount={totalCount}
        loading={loading}
        isEmpty={!entries.length}
        emptyTitle={filtered ? 'No matching battles' : 'No recorded battles'}
        emptyDescription="Try adjusting your search or filters"
      >
        <div className="space-y-4">
          {sortedGroups.map((group) => (
            <div
              key={`${group.loopIndex}-${group.set}-${group.rarity}-${group.encounterId}`}
            >
              <div className="sticky top-0 z-10 bg-[color-mix(in_srgb,var(--bg-primary)_95%,transparent)] backdrop-blur-xs px-3 py-2 mb-2 rounded-lg border border-(--card-border)">
                <h4 className="text-sm font-bold text-primary-wh40k">
                  Lap {displayLap(group.loopIndex)} ·{' '}
                  {normalizeRarity(group.rarity)
                    ? getRarityPrefix(normalizeRarity(group.rarity)!)
                    : 'L'}
                  {group.set + 1}{' '}
                  {group.encounterId === 0
                    ? 'Bosses'
                    : `Prime ${group.encounterId}`}
                </h4>
              </div>

              <div
                className="min-w-0 pb-1"
                role="group"
                aria-label={`Lap ${displayLap(group.loopIndex)} · ${group.rarity} stage ${group.set + 1} · ${group.encounterId ? `Prime ${group.encounterId}` : 'Boss'}`}
              >
                <div className="min-w-0 space-y-1.5">
                  {group.entries.map((entry) => (
                    <BattleLogEntryRow
                      key={entry.id}
                      entry={entry}
                      heroMappings={heroMappings}
                      guildPerformancePctMap={guildPerformancePctMap}
                      clusterPerformancePctMap={clusterPerformancePctMap}
                      clusterCode={clusterCode}
                      hasMounted={hasMounted}
                      desktopPrimary={
                        <div className="flex min-w-0 items-center gap-2">
                          {renderPlayerAvatar(entry)}
                          {renderPlayerName(entry)}
                        </div>
                      }
                      desktopSecondary={
                        <div className="flex items-center gap-1 text-secondary-wh40k overflow-hidden min-w-0">
                          {renderBossName(entry)}
                        </div>
                      }
                      mobileIdentity={
                        <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
                          <div className="flex min-w-0 basis-32 grow items-center gap-2">
                            {renderPlayerAvatar(entry)}
                            {renderPlayerName(entry)}
                          </div>
                          <div className="flex min-w-0 max-w-full items-center gap-1 text-xs text-secondary-wh40k">
                            {renderBossName(entry)}
                          </div>
                        </div>
                      }
                    />
                  ))}
                </div>
              </div>
            </div>
          ))}
        </div>
      </BattleLogTable>
    </Panel>
  )
}

'use client'

import { useMemo, useEffect, useRef, useState } from 'react'
import { lapNumbering } from '@/app/components/dashboard-summary/lap-numbering'
import { normalizeRarity, type Rarity } from '@tacticus/app-core/rarity-utils'

import { dbClient } from '@/app/lib/db/client'
import { loadHeroCatalog } from '@/app/lib/catalogs'
import { useDataContext } from '@/app/lib/hooks/useDataContext'
import { useAsyncPerformance } from '@/app/hooks/usePerformance'
import { createComponentLogger } from '@/app/lib/logging/client'
import {
  normalizeMetaTeams,
  type HeroMapping
} from '@/app/lib/utils/battle-log-helpers'
import { formatGuildDisplayLabel } from '@/app/lib/format/guild'
import { GUILD_DISPLAY_COMPACT } from '@/app/lib/guild-config-selects'
import type { BossStatsRow } from '../../lib/boss-player-aggregates'
import {
  buildBossCatalogModel,
  buildBossLeaderboardRows,
  categorizeBossLeaderboardRows,
  resolveBossHeroMappings,
  type BossCatalogRecord,
  type BossCatalogModel,
  type BossLeaderboardRowsModel,
  type RawBossLeaderboardRecord
} from './data-model'
import { findSelectedBoss, getBossId } from './model'

const logger = createComponentLogger(
  'leaderboards.components.useBossLeaderboardData'
)

type Results = {
  rows: BossLeaderboardRowsModel
  mappings: Map<string, HeroMapping>
  missingAverages: boolean
}
interface CatalogState {
  scope: string
  model: BossCatalogModel
  displayLap: ReturnType<typeof lapNumbering>
  failed: boolean
}
const emptyCatalog = buildBossCatalogModel([])
const emptyMappings = new Map<string, HeroMapping>()

/** The catalog, current target and optional category data resolve independently.
 * Key every result by the encounter and scope before presenting it. */
export function useBossLeaderboardData(
  season: string,
  includeSinglePass = false
) {
  const { measureAsync } = useAsyncPerformance()
  const { context, loading: contextLoading } = useDataContext()
  const { clusterCode, guildCode } = context
  const allowed = Boolean(clusterCode || guildCode)
  const supabase = dbClient()
  const [target, setSelectedBossId] = useState('')
  const [rarities, setRarities] = useState<Rarity[] | null>(null)
  const [guildLabels, setGuildLabels] = useState<Record<string, string>>({})
  const [metaTeams, setMetaTeams] = useState<
    ReturnType<typeof normalizeMetaTeams>
  >([])
  const [catalog, setCatalog] = useState<CatalogState | null>(null)
  const [record, setRecord] = useState<{
    key: string
    results: Results | null
  } | null>(null)
  const [catalogAttempt, setCatalogAttempt] = useState(0)
  const [resultAttempt, setResultAttempt] = useState(0)
  const cache = useRef(new Map<string, Results>())
  const scope = JSON.stringify([season, clusterCode, guildCode, catalogAttempt])

  useEffect(() => {
    if (!allowed || contextLoading) return
    let cancelled = false
    async function fetchCategories() {
      const { data, error } = await supabase
        .from('meta_teams')
        .select('team_name, trigger_heroes, match_type')
        .order('sort_order')
      if (error) throw error
      if (!cancelled) setMetaTeams(normalizeMetaTeams(data ?? []))
    }
    void fetchCategories().catch((err) =>
      logger.warn({ err }, 'Category labels unavailable')
    )
    return () => {
      cancelled = true
    }
  }, [supabase, allowed, contextLoading])

  useEffect(() => {
    if (contextLoading || !allowed || !season) return
    let cancelled = false
    void measureAsync('loadBosses', async () => {
      void loadHeroCatalog().catch((error) =>
        logger.warn({ error }, 'Failed to warm hero catalog')
      )
      let query = supabase
        .from('EOT_GR_data')
        .select(
          'Name, tier, set, rarity, encounterId, cluster_code, Guild, damageType, damageDealt, loopIndex'
        )
        .eq('Season', season)
        .not('Name', 'is', null)
        .order('startedOn', { ascending: false })
      if (clusterCode) query = query.eq('cluster_code', clusterCode)
      else if (guildCode) query = query.eq('Guild', guildCode)
      const { data, error } = await query

      if (cancelled) return
      if (error) throw error
      const rows = (data ?? []) as unknown as BossCatalogRecord[]
      const raw = rows.flatMap((row) =>
        row.loopIndex == null ? [] : [row.loopIndex]
      )
      setCatalog({
        scope,
        model: buildBossCatalogModel(rows),
        displayLap: lapNumbering(raw),
        failed: false
      })
    }).catch((err) => {
      if (cancelled) return
      logger.error({ err }, 'Error loading boss encounters')
      setCatalog({
        scope,
        model: emptyCatalog,
        displayLap: lapNumbering([]),
        failed: true
      })
    })
    return () => {
      cancelled = true
    }
  }, [
    contextLoading,
    allowed,
    season,
    scope,
    clusterCode,
    guildCode,
    measureAsync,
    supabase
  ])

  const current = catalog?.scope === scope ? catalog : null
  const model = current?.model ?? emptyCatalog
  const {
    availableBosses,
    singlePassBosses,
    availableRarities,
    defaultRarities
  } = model
  const selectedRarities = rarities?.length ? rarities : defaultRarities
  const filteredBosses = useMemo(() => {
    const bosses = includeSinglePass
      ? [...availableBosses, ...singlePassBosses]
      : availableBosses
    return bosses.filter((boss) => {
      const rarity = normalizeRarity(boss.rarity)
      // A single-pass-only difficulty has no separate rarity switch.
      return (
        !selectedRarities.length ||
        (!!rarity &&
          (selectedRarities.includes(rarity) ||
            !availableRarities.includes(rarity)))
      )
    })
  }, [
    availableBosses,
    singlePassBosses,
    availableRarities,
    includeSinglePass,
    selectedRarities
  ])
  const selectedBoss =
    findSelectedBoss(filteredBosses, target) ??
    findSelectedBoss(filteredBosses, model.defaultBossId ?? '') ??
    filteredBosses[0] ??
    null
  const selectedBossId = selectedBoss ? getBossId(selectedBoss) : ''
  const key = JSON.stringify([scope, selectedBossId, resultAttempt])

  useEffect(() => {
    if (!selectedBoss || contextLoading || !allowed) return
    let cancelled = false
    const cacheKey = JSON.stringify([scope, selectedBossId])
    async function loadResults() {
      const hit = cache.current.get(cacheKey)
      if (hit) return hit
      if (!selectedBoss) throw new Error('No target')
      let leaderboardQuery = supabase
        .from('EOT_GR_data')
        .select(
          'displayName, userId, Guild, damageDealt, completedOn, heroDetails, machineOfWarDetails, tier, loopIndex, cluster_code'
        )
        .eq('Season', season)
        .eq('Name', selectedBoss.Name)
        .eq('rarity', selectedBoss.rarity)
        .eq('set', selectedBoss.set)
        .eq('encounterId', selectedBoss.encounterId)
        .eq('damageType', 'Battle')
        .gt('damageDealt', 0)
        .order('damageDealt', { ascending: false })
        .limit(100)
      let statsQuery = supabase
        .from('EOT_GR_data')
        .select('displayName, userId, Guild, damageDealt, remainingHp, maxHp')
        .eq('Season', season)
        .eq('Name', selectedBoss.Name)
        .eq('rarity', selectedBoss.rarity)
        .eq('set', selectedBoss.set)
        .eq('encounterId', selectedBoss.encounterId)
        .eq('damageType', 'Battle')
        .gt('damageDealt', 0)
        .order('startedOn', { ascending: false })
      if (clusterCode) {
        leaderboardQuery = leaderboardQuery.eq('cluster_code', clusterCode)
        statsQuery = statsQuery.eq('cluster_code', clusterCode)
      } else if (guildCode) {
        leaderboardQuery = leaderboardQuery.eq('Guild', guildCode)
        statsQuery = statsQuery.eq('Guild', guildCode)
      }
      const [leaderboardResult, statsResult] = await Promise.all([
        leaderboardQuery,
        Promise.resolve(statsQuery).catch(() => ({ data: null, error: true }))
      ])

      if (leaderboardResult.error) throw leaderboardResult.error
      const statsRows = (statsResult.data ?? []) as unknown as BossStatsRow[]
      const missingAverages =
        Boolean(statsResult.error) || statsRows.length >= 10000
      if (missingAverages)
        logger.warn({ rowCount: statsRows.length }, 'Boss averages unavailable')
      const rows = buildBossLeaderboardRows(
        (leaderboardResult.data ?? []) as unknown as RawBossLeaderboardRecord[],
        missingAverages ? [] : statsRows,
        selectedBoss
      )
      const mappings = await resolveBossHeroMappings(
        rows.heroIds,
        loadHeroCatalog
      ).catch((err) => {
        logger.warn({ err }, 'Team portraits unavailable')
        return emptyMappings
      })
      const results = { rows, mappings, missingAverages }
      if (!cancelled && !missingAverages) cache.current.set(cacheKey, results)
      return results
    }
    void measureAsync('loadLeaderboardData', loadResults)
      .then((results) => {
        if (!cancelled) setRecord({ key, results })
      })
      .catch((err) => {
        if (cancelled) return
        logger.error({ err }, 'Error fetching leaderboard')
        setRecord({ key, results: null })
      })
    return () => {
      cancelled = true
    }
  }, [
    selectedBoss,
    selectedBossId,
    scope,
    key,
    contextLoading,
    allowed,
    season,
    supabase,
    measureAsync,
    clusterCode,
    guildCode
  ])

  const snapshot = selectedBoss && record?.key === key ? record : null
  const results = snapshot?.results
  const { maxRows: leaderboardData, averageRows: avgLeaderboardData } = useMemo(
    () =>
      results
        ? categorizeBossLeaderboardRows(
            results.rows,
            results.mappings,
            metaTeams
          )
        : { maxRows: [], averageRows: [] },
    [results, metaTeams]
  )

  useEffect(() => {
    const guilds = [
      ...new Set(
        [...leaderboardData, ...avgLeaderboardData]
          .map((entry) => entry.Guild)
          .filter(Boolean)
      )
    ]
    const missing = guilds.filter((guild) => !(guild in guildLabels))
    if (missing.length === 0) return
    let cancelled = false
    void (async () => {
      const { data, error } = await supabase
        .from('guild_config')
        .select(GUILD_DISPLAY_COMPACT)
        .in('guild_code', missing)
      if (cancelled || error || !data) return
      setGuildLabels((previous) => {
        const next = { ...previous }
        for (const guild of data) {
          if (guild.guild_code) {
            next[guild.guild_code] = formatGuildDisplayLabel(
              guild,
              guild.guild_code
            )
          }
        }
        for (const guild of missing) {
          next[guild] ??= formatGuildDisplayLabel(null, guild)
        }
        return next
      })
    })().catch((error) => logger.warn({ error }, 'Guild labels unavailable'))
    return () => {
      cancelled = true
    }
  }, [avgLeaderboardData, guildLabels, leaderboardData, supabase])

  const retry = () => {
    if (current?.failed) setCatalogAttempt((n) => n + 1)
    else setResultAttempt((n) => n + 1)
  }
  return {
    context,
    selectedBossId,
    selectedBoss,
    setSelectedBossId,
    filteredBosses,
    availableBosses,
    singlePassBosses,
    availableRarities,
    defaultRarities,
    selectedRarities,
    setSelectedRarities: setRarities,
    resetSelectedRarities: () => setRarities(null),
    leaderboardData,
    avgLeaderboardData,
    heroMappings: results?.mappings ?? emptyMappings,
    guildLabels,
    loading:
      contextLoading ||
      (allowed && !!season && (!current || Boolean(selectedBoss && !snapshot))),
    displayLap: current?.displayLap,
    noAccess: !contextLoading && !allowed,
    failed: Boolean(current?.failed) || snapshot?.results === null,
    missingAverages: results?.missingAverages ?? false,
    retry
  }
}

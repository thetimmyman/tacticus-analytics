'use client'

import { useState, useEffect } from 'react'
import { assertClientSession, dbClient } from '@/app/lib/db/client'
import { loadHeroCatalog } from '@/app/lib/catalogs'
import { createComponentLogger } from '@/app/lib/logging/client'
import {
  buildPerformanceLookupKey,
  type PlayerBossPerformanceRow,
  toNullableNumber
} from '@/app/lib/utils/battle-log-performance'
import {
  parseHeroDetails,
  parseMachineOfWarDetails,
  normalizeMetaTeams,
  detectCategories,
  buildHeroMappingMap,
  type BattleLogEntry,
  type HeroMapping,
  type MetaTeamNormalized
} from '@/app/lib/utils/battle-log-helpers'

const logger = createComponentLogger('hooks.useBattleLogData')

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type QueryModifier = (query: any) => any

export interface UseBattleLogDataConfig {
  guild: string | null
  season: string | null
  page: number
  pageSize: number
  selectColumns?: string
  orderBy?: Array<{ column: string; ascending: boolean }>
  buildFilters?: QueryModifier
  enabled?: boolean
  deps?: unknown[]
}

export interface UseBattleLogDataResult {
  entries: BattleLogEntry[]
  loading: boolean
  failed: boolean
  partial: boolean
  retry: () => void
  totalCount: number
  heroMappings: Map<string, HeroMapping>
  metaTeams: MetaTeamNormalized[]
  guildPerformancePctMap: Map<string, number | null>
  clusterPerformancePctMap: Map<string, number | null>
}

const DEFAULT_SELECT =
  'id, displayName, Name, damageDealt, damageType, tier, set, rarity, loopIndex, completedOn, remainingHp, maxHp, heroDetails, machineOfWarDetails, encounterId'

const DEFAULT_ORDER: Array<{ column: string; ascending: boolean }> = [
  { column: 'completedOn', ascending: false },
  { column: 'loopIndex', ascending: false }
]

type BattlePage = Omit<UseBattleLogDataResult, 'retry'>
function blank(): BattlePage {
  return {
    entries: [],
    totalCount: 0,
    loading: false,
    failed: false,
    partial: false,
    heroMappings: new Map(),
    metaTeams: [],
    guildPerformancePctMap: new Map(),
    clusterPerformancePctMap: new Map()
  }
}
const pending = { ...blank(), loading: true }

async function loadPage(config: UseBattleLogDataConfig, signal: AbortSignal) {
  const {
    page,
    pageSize,
    buildFilters,
    orderBy = DEFAULT_ORDER,
    selectColumns = DEFAULT_SELECT
  } = config
  await assertClientSession()
  signal.throwIfAborted()
  const client = dbClient()
  // One snapshot. A second count query could see newly synced attacks.
  // eot-gr-data-requires-order: order by the selected columns and break ties by id.
  let query = client
    .from('EOT_GR_data')
    .select(selectColumns, { count: 'exact' })
  if (buildFilters) query = buildFilters(query)
  for (const { column, ascending } of orderBy)
    query = query.order(column, { ascending })
  if (!orderBy.some((o) => o.column === 'id'))
    query = query.order('id', { ascending: false })
  const start = page * pageSize
  const range = query.range(start, start + pageSize - 1)
  const result = await (typeof range.abortSignal === 'function'
    ? range.abortSignal(signal)
    : range)
  const { error, data, count } = result as {
    data: BattleLogEntry[] | null
    error: unknown
    count: number | null
  }
  if (error) throw error
  if (
    !data ||
    count == null ||
    !Number.isSafeInteger(count) ||
    count < 0 ||
    data.length !== Math.max(0, Math.min(pageSize, count - start)) ||
    new Set(data.map((row) => row.id)).size !== data.length
  ) {
    throw new Error('Incomplete battle page')
  }
  return { ...blank(), entries: data, totalCount: count }
}

// These lookups enrich a valid page. If one is unavailable, keep the attacks
// usable and leave its values blank instead of borrowing a previous snapshot.
async function withDetails(
  page: BattlePage,
  { guild, season }: UseBattleLogDataConfig,
  signal: AbortSignal
): Promise<BattlePage> {
  const client = dbClient()
  const heroIds = new Set<string>()
  for (const entry of page.entries) {
    for (const id of parseHeroDetails(entry.heroDetails)) heroIds.add(id)
    const machine = parseMachineOfWarDetails(entry.machineOfWarDetails)
    if (machine) heroIds.add(machine)
  }
  const guildPerformancePctMap = new Map<string, number | null>(),
    clusterPerformancePctMap = new Map<string, number | null>()
  async function comparisons() {
    if (!guild || !season) return
    const request = client.rpc('get_player_boss_performance', {
      guild_code_param: guild,
      season_param: season
    })
    const { data, error } = await (typeof request.abortSignal === 'function'
      ? request.abortSignal(signal)
      : request)
    if (error) throw error
    for (const row of (data ?? []) as PlayerBossPerformanceRow[]) {
      const key = buildPerformanceLookupKey({
        displayName: row.display_name,
        bossName: row.boss_name,
        encounterId: row.encounter_id,
        setNum: row.set_num,
        rarity: row.rarity
      })
      guildPerformancePctMap.set(key, toNullableNumber(row.player_vs_guild_avg))
      clusterPerformancePctMap.set(
        key,
        toNullableNumber(row.player_vs_cluster_avg)
      )
    }
  }
  async function units() {
    if (!heroIds.size) return new Map<string, HeroMapping>()
    return buildHeroMappingMap(await loadHeroCatalog(), heroIds)
  }
  async function teams() {
    if (!heroIds.size) return []
    const { data, error } = await client
      .from('meta_teams')
      .select('team_name, trigger_heroes, match_type')
      .order('sort_order')
    if (error) throw error
    return normalizeMetaTeams(data ?? [])
  }
  const [averages, mappings, categories] = await Promise.allSettled([
    comparisons(),
    units(),
    teams()
  ])
  signal.throwIfAborted()
  const metaTeams = categories.status === 'fulfilled' ? categories.value : []
  const heroMappings =
    mappings.status === 'fulfilled'
      ? mappings.value
      : new Map<string, HeroMapping>()
  const entries = page.entries.map((entry) => {
    const names = parseHeroDetails(entry.heroDetails).map(
      (id) => heroMappings.get(id)?.display_name || id
    )
    return { ...entry, categories: detectCategories(names, metaTeams) }
  })
  return {
    ...page,
    entries,
    metaTeams,
    heroMappings,
    guildPerformancePctMap,
    clusterPerformancePctMap,
    partial: [averages, mappings, categories].some(
      (result) => result.status === 'rejected'
    )
  }
}

export function useBattleLogData(
  config: UseBattleLogDataConfig
): UseBattleLogDataResult {
  const {
    guild,
    season,
    page,
    pageSize,
    enabled = true,
    orderBy,
    selectColumns,
    deps = []
  } = config
  const [attempt, setAttempt] = useState(0)
  const scope = JSON.stringify([
    guild,
    season,
    pageSize,
    orderBy,
    selectColumns,
    deps,
    enabled
  ])
  const key = JSON.stringify([scope, page])
  const [snapshot, setSnapshot] = useState<{
    key: string
    scope: string
    data: BattlePage
  }>()

  useEffect(() => {
    if (!enabled) return
    const controller = new AbortController()
    const { signal } = controller
    const commit = (data: BattlePage) => {
      if (!signal.aborted) setSnapshot({ key, scope, data })
    }
    async function read() {
      if (snapshot?.key === key && snapshot.data.partial) {
        const data = snapshot.data
        try {
          commit(await withDetails(data, config, signal))
        } catch {
          commit(data)
        }
        return
      }
      if (snapshot?.key === key && snapshot.data.failed) commit(pending)
      let data
      try {
        data = await loadPage(config, signal)
      } catch (error) {
        if (!signal.aborted) {
          logger.error({ error }, 'Error fetching battle log data')
          commit({ ...blank(), failed: true })
        }
        return
      }
      if (signal.aborted) return
      commit(data)
      if (data.entries.length) {
        try {
          commit(await withDetails(data, config, signal))
        } catch {
          commit({ ...data, partial: true })
        }
      }
    }
    void read()
    return () => controller.abort()
    // The key includes every filter parameter, independent of callback identity.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, scope, enabled, attempt])
  return {
    ...(snapshot?.key === key
      ? snapshot.data
      : snapshot?.scope === scope
        ? { ...pending, totalCount: snapshot.data.totalCount }
        : pending),
    retry: () => setAttempt((value) => value + 1)
  }
}

// Select the first page synchronously. A filter change must never ask for
// the previous selection's last page before starting the new read.
export function useBattlePage(filters: readonly unknown[]) {
  const key = JSON.stringify(filters)
  const [selection, select] = useState({ key, page: 0 })
  if (key !== selection.key) select({ key, page: 0 })
  return {
    page: key === selection.key ? selection.page : 0,
    setPage: (page: number) => select({ key, page })
  }
}

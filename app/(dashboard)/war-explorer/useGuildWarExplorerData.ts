import { useEffect, useState, useTransition, useOptimistic } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { useQuery } from '@tanstack/react-query'
import { dbClient, assertClientSession } from '@/app/lib/db/client'
import { completeRows } from '@/app/lib/analytics/complete-rows'
import {
  buildZoneSearchClauses,
  searchClauses,
  explorerSelection,
  explorerHref,
  matchPage,
  pageSize,
  type ExplorerSelection,
  type WarExplorerTab
} from './explorer-model'

async function readMatches(guild: string, signal: AbortSignal) {
  await assertClientSession()
  return completeRows(
    (from, to) =>
      dbClient()
        .from('guild_war_matches')
        .select(
          'id,war_id,opponent_guild_name,opponent_guild_code,opponent_is_unknown,war_status,war_result,guild_score,opponent_score,war_start_date,war_end_date,war_season,battlefield_level',
          { count: 'exact' }
        )
        .eq('guild_code', guild)
        .order('war_start_date', { ascending: false, nullsFirst: false })
        .order('id')
        .range(from, to)
        .abortSignal(signal),
    (row) => row.id
  )
}

function readRows<T>(
  output: {
    data: T[] | null
    count: number | null
    error: { code: string } | null
  },
  page: number
) {
  const { data, count, error } = output
  if (error?.code === 'PGRST103' && page > 0) return { rows: [], count: 0 }
  if (error) throw error
  if (!data || count == null) throw new Error('Incomplete war report')
  return { rows: data, count }
}

async function readDetail(
  guild: string,
  { tab, q, filter, page, war, sort }: ExplorerSelection,
  signal: AbortSignal
) {
  await assertClientSession()
  const start = page * pageSize
  if (tab === 'activity') {
    let query = dbClient()
      .from('guild_war_player_attempts')
      .select(
        'id,war_id,player_name,attacker_guild_name,defender_player_name,is_guild_member,attempt_number,attempt_status,attempt_result,score_earned,attempt_debuff,attempt_start_time,guild_war_zones(zone_type,zone_number)',
        { count: 'exact' }
      )
      .eq('guild_code', guild)
    if (war) query = query.eq('war_id', war)
    if (filter) query = query.eq('is_guild_member', filter === 'guild')
    if (q) query = query.or(searchClauses(q))
    const key =
      sort === 'score'
        ? 'score_earned'
        : sort === 'debuff'
          ? 'attempt_debuff'
          : 'attempt_start_time'
    const output = await query
      .order(key, { ascending: sort === 'old', nullsFirst: false })
      .order('id')
      .range(start, start + pageSize - 1)
      .abortSignal(signal)
    return { tab, ...readRows(output, page) }
  }
  if (tab === 'zones') {
    let query = dbClient()
      .from('guild_war_zones')
      .select(
        'id,war_id,zone_number,zone_type,zone_status,assigned_players,updated_at,guild_war_player_attempts(score_earned,is_guild_member)',
        { count: 'exact' }
      )
      .eq('guild_code', guild)
    if (war) query = query.eq('war_id', war)
    if (filter) query = query.eq('zone_status', filter)
    if (q) query = query.or(buildZoneSearchClauses(q))
    const output = await query
      .order(sort === 'number' ? 'zone_number' : 'updated_at', {
        ascending: sort === 'old' || sort === 'number',
        nullsFirst: false
      })
      .order('id')
      .range(start, start + pageSize - 1)
      .abortSignal(signal)
    return { tab, ...readRows(output, page) }
  }
  throw new Error('No detail tab selected')
}
export type ExplorerPage =
  Awaited<ReturnType<typeof readDetail>> | ReturnType<typeof matchPage>

export function useGuildWarExplorerData(guild: string | null | undefined) {
  const params = useSearchParams()
  const router = useRouter()
  const [pending, transition] = useTransition()
  const [selection, select] = useOptimistic(explorerSelection(params))
  const [draft, type] = useState<string | null>(null)
  const text = draft ?? selection.q
  const q = text.trim()
  const editing = q !== selection.q
  const target = explorerHref(params, { ...selection, q, page: 0 })
  useEffect(() => {
    const restore = () => type(null)
    window.addEventListener('popstate', restore)
    return () => window.removeEventListener('popstate', restore)
  }, [])
  useEffect(() => {
    if (!editing || pending) return
    const timer = window.setTimeout(
      () => router.replace(target, { scroll: false }),
      250
    )
    return () => window.clearTimeout(timer)
  }, [target, router, editing, pending])

  const change = (patch: Partial<ExplorerSelection>) => {
    const next = { ...selection, q, page: 0, ...patch }
    type(null)
    transition(() => {
      select(next)
      router.push(explorerHref(params, next), { scroll: false })
    })
  }
  const switchTab = (tab: WarExplorerTab, war = selection.war) => {
    if (tab !== selection.tab)
      change({
        tab,
        war: tab === 'matches' ? '' : war,
        q: '',
        filter: '',
        sort: ''
      })
  }
  const matches = useQuery({
    queryKey: ['warExplorer', 'matches', guild],
    queryFn: ({ signal }) => readMatches(guild!, signal),
    staleTime: 60000,
    enabled: !!guild
  })
  const details = useQuery({
    queryKey: ['warExplorer', 'details', guild, selection],
    queryFn: ({ signal }) => readDetail(guild!, selection, signal),
    enabled: !!guild && selection.tab !== 'matches',
    staleTime: 30000
  })
  const archive = selection.tab === 'matches'
  const query = archive ? matches : details
  const result = archive
    ? matches.data && matchPage(matches.data, selection)
    : details.data
  return {
    selection,
    text,
    type,
    editing,
    change,
    switchTab,
    result,
    query,
    matches,
    season: params.get('season')
  }
}

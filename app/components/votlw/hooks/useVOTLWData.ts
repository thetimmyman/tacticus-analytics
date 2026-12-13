'use client'

import type { AwardRuleSnapshot } from '../award-settings'
import { useQuery } from '@tanstack/react-query'
import { formatGuildDisplayLabel } from '@/app/lib/format/guild'
import { dbClient } from '@/app/lib/db/client'
import {
  calculateVOTLWPoints,
  normalizeBattleEntry,
  type RawBattleEntry
} from '@/app/components/votlw/utils/votlwCalculations'
import type {
  PlayerPoints,
  SetWinner,
  SeasonResults,
  BattleEntry,
  TokenUsagePlayer
} from '@tacticus/app-core/votlw.types'

interface RpcSetWinnerRow {
  rarity: string
  set: number
  levelString: string
  bossName?: string | null
  gold?: { player?: string | null; value?: number | null } | null
  silver?: { player?: string | null; value?: number | null } | null
  bronze?: { player?: string | null; value?: number | null } | null
  mostDamage?: { player?: string | null; value?: number | null } | null
  sideBoss1?: { player?: string | null; value?: number | null } | null
  sideBoss2?: { player?: string | null; value?: number | null } | null
  biggestHit?: { player?: string | null; value?: number | null } | null
}

interface TokenUsageRow {
  display_name: string | null
  tokens_used: number | null
  max_possible_tokens: number | null
  first_token_time?: string | null
}

const mapBattleEntries = (raw?: RawBattleEntry[] | null): BattleEntry[] =>
  (raw ?? []).map((entry) => normalizeBattleEntry(entry))

const mapSetWinners = (rows?: RpcSetWinnerRow[] | null): SetWinner[] =>
  (rows ?? []).map((row) => ({
    rarity: row.rarity === 'Mythic' ? 'Mythic' : 'Legendary',
    set: row.set,
    levelString: row.levelString,
    bossName: row.bossName ?? 'Unknown Boss',
    gold: row.gold?.player ?? '',
    goldValue: row.gold?.value ?? undefined,
    silver: row.silver?.player ?? '',
    silverValue: row.silver?.value ?? undefined,
    bronze: row.bronze?.player ?? '',
    bronzeValue: row.bronze?.value ?? undefined,
    mostDamage: row.mostDamage?.player ?? '',
    mostDamageValue: row.mostDamage?.value ?? undefined,
    sideBoss1: row.sideBoss1?.player ?? '',
    sideBoss1Value: row.sideBoss1?.value ?? undefined,
    sideBoss2: row.sideBoss2?.player ?? '',
    sideBoss2Value: row.sideBoss2?.value ?? undefined,
    biggestHit: row.biggestHit?.player ?? '',
    biggestHitValue: row.biggestHit?.value ?? undefined
  }))

const mapTokenUsageRows = (rows?: TokenUsageRow[] | null): TokenUsagePlayer[] =>
  (rows ?? []).map((row) => ({
    display_name: row.display_name ?? 'Unknown',
    tokens_used: row.tokens_used ?? 0,
    max_possible_tokens: row.max_possible_tokens ?? 0,
    battles_fought: row.tokens_used ?? 0,
    first_token_time: row.first_token_time ?? undefined
  }))

export interface VOTLWData {
  playerPoints: PlayerPoints[]
  setWinners: SetWinner[]
  seasonAwards: SeasonResults | null
  offenderThreshold: number
  abuserThreshold: number
  applyTokenOffenderFiltering: boolean
  guildLabel: string
  ruleSnapshot?: AwardRuleSnapshot
  ended: boolean | null
  improvementUnavailable: boolean
  missingUsage: boolean
  attempts: number
}

type SeasonPayload = {
  all_battles?: RawBattleEntry[] | null
  bomb_data?: RawBattleEntry[] | null
}
type Improvement = { player?: string | null; improvementPct?: number | null }

export async function fetchVOTLWData(
  selectedGuild: string,
  selectedSeason: string
): Promise<VOTLWData> {
  const supabase = dbClient()
  const [settings, calendar] = await Promise.all([
    supabase
      .from('guild_config')
      .select(
        'display_name,token_offender_threshold,token_abuser_threshold,apply_token_offender_filtering,cluster_code'
      )
      .eq('guild_code', selectedGuild)
      .single(),
    supabase
      .from('season_calendar')
      .select('ends_at')
      .eq('season_id', Number(selectedSeason))
      .maybeSingle()
  ])
  if (settings.error || !settings.data)
    throw new Error('Missing guild settings')
  const guild = settings.data
  const applyTokenOffenderFiltering = Boolean(
    guild.apply_token_offender_filtering
  )
  const threshold = guild.token_offender_threshold || 4
  const end =
    calendar.error || !calendar.data?.ends_at
      ? NaN
      : Date.parse(calendar.data.ends_at)
  const ended = Number.isFinite(end) ? end < Date.now() : null
  // The allowance covers the whole season. Never treat unused future tokens
  // as missed, or apply the rule without a confirmed end.
  const active = applyTokenOffenderFiltering && ended === true
  const cluster = guild.cluster_code ?? undefined
  const params = {
    p_guild_code: selectedGuild,
    p_season: selectedSeason,
    p_cluster_code: cluster
  }
  const [season, sets, improvement, tokens] = await Promise.all([
    supabase.rpc('get_votlw_season_awards_data', params),
    // Precomputed medals ignore the token rule. The existing scoring engine
    // computes them from the same battles when the rule takes effect.
    active ? null : supabase.rpc('get_votlw_set_winners', params),
    supabase.rpc('get_votlw_most_improved_player', params),
    active
      ? supabase
          .from('season_token_usage')
          .select(
            'display_name,tokens_used,max_possible_tokens,first_token_time'
          )
          .eq('guild_code', selectedGuild)
          .eq('season_id', selectedSeason)
      : null
  ])
  const payload = season.data as SeasonPayload | null
  if (
    season.error ||
    !Array.isArray(payload?.all_battles) ||
    !Array.isArray(payload.bomb_data)
  )
    throw new Error('Missing season results')
  if (sets && (sets.error || !Array.isArray(sets.data)))
    throw new Error('Missing stage results')
  if (tokens && (tokens.error || !Array.isArray(tokens.data)))
    throw new Error('Missing token totals')

  const battles = mapBattleEntries(payload.all_battles)
  const bombs = mapBattleEntries(payload.bomb_data)
  const winners = mapSetWinners(sets?.data as RpcSetWinnerRow[] | undefined)
  const usage = mapTokenUsageRows(tokens?.data)
  const knownUsage = new Set(
    (tokens?.data ?? [])
      .filter(
        (row) => row.tokens_used !== null && row.max_possible_tokens !== null
      )
      .map((row) => row.display_name)
  )
  const excluded = new Set<string>()
  for (const row of usage) {
    if (row.max_possible_tokens - row.tokens_used >= threshold)
      excluded.add(row.display_name)
  }
  const improved = improvement.error
    ? null
    : (improvement.data as Improvement | null)
  const mostImprovedOverride =
    improved?.player &&
    !excluded.has(improved.player) &&
    typeof improved.improvementPct === 'number'
      ? { player: improved.player, improvementPct: improved.improvementPct }
      : undefined
  const results = await calculateVOTLWPoints(
    battles,
    bombs,
    excluded,
    usage,
    selectedGuild,
    selectedSeason,
    cluster,
    {
      setWinnersOverride: winners.length ? winners : undefined,
      mostImprovedOverride
    }
  )
  return {
    ...results,
    guildLabel: formatGuildDisplayLabel({
      display_name: guild.display_name,
      guild_code: selectedGuild
    }),
    offenderThreshold: threshold,
    abuserThreshold: guild.token_abuser_threshold || 5,
    applyTokenOffenderFiltering,
    ended,
    ruleSnapshot: {
      applyTokenOffenderFiltering,
      tokenOffenderThreshold: guild.token_offender_threshold,
      tokenAbuserThreshold: guild.token_abuser_threshold
    },
    missingUsage:
      active &&
      [...battles, ...bombs].some((row) => !knownUsage.has(row.displayName)),
    improvementUnavailable:
      !!improvement.error ||
      !!(improved?.player && improved.improvementPct == null),
    attempts: battles.length
  }
}

export function useVOTLWData(selectedGuild: string, selectedSeason: string) {
  return useQuery({
    queryKey: ['votlw-data', selectedGuild, selectedSeason],
    queryFn: () => fetchVOTLWData(selectedGuild, selectedSeason),
    enabled: Boolean(selectedGuild && selectedSeason),
    staleTime: 30000,
    gcTime: 5 * 60 * 1000
  })
}

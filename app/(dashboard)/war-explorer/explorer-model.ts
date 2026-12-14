import { formatGuildDisplayLabel, isGuildUuid } from '@/app/lib/format/guild'
import { battleSearchPattern } from '@/app/lib/utils/battle-log-helpers'
import {
  KNOWN_ZONE_TYPES,
  zoneDisplayName,
  zoneShortName
} from '@/app/lib/war/war-naming'
import {
  knownOpponent,
  type WarMatch
} from '../wars/_components/war-reports-model'

const date = new Intl.DateTimeFormat('en-US', {
  year: 'numeric',
  month: 'short',
  day: 'numeric'
})
const time = new Intl.DateTimeFormat('en-US', {
  hour: '2-digit',
  minute: '2-digit'
})

export function warStamp(at: string | null, mounted: boolean) {
  if (!mounted || !at) return null
  const ms = Date.parse(at)
  return Number.isFinite(ms)
    ? { date: date.format(ms), time: time.format(ms) }
    : null
}

export const pageSize = 25
export const explorerTabs = [
  {
    id: 'matches',
    label: 'War Results',
    search: 'Opponent name or code',
    filter: 'Match result',
    choices: [
      ['', 'All results'],
      ['win', 'Wins'],
      ['loss', 'Losses'],
      ['draw', 'Draws'],
      ['active', 'Active'],
      ['cancelled', 'Cancelled']
    ],
    orders: [
      ['', 'Newest first'],
      ['old', 'Oldest first'],
      ['close', 'Closest first'],
      ['score', 'Guild score']
    ]
  },
  {
    id: 'activity',
    label: 'Player Activity',
    search: 'Player or attacking guild',
    filter: 'Attacking side',
    choices: [
      ['', 'Both sides'],
      ['guild', 'Your guild'],
      ['opponent', 'Opponent']
    ],
    orders: [
      ['', 'Newest first'],
      ['old', 'Oldest first'],
      ['score', 'Most points'],
      ['debuff', 'Highest debuff']
    ]
  },
  {
    id: 'zones',
    label: 'Zone Assignments',
    search: 'Zone name',
    filter: 'Zone status',
    choices: [
      ['', 'All statuses'],
      ['assigned', 'Assigned'],
      ['available', 'Available'],
      ['in_progress', 'In progress'],
      ['completed', 'Completed']
    ],
    orders: [
      ['', 'Latest update'],
      ['old', 'Oldest update'],
      ['number', 'Zone number']
    ]
  }
] as const
export type WarExplorerTab = (typeof explorerTabs)[number]['id']
export function isValidWarExplorerTab(
  tab: string | null
): tab is WarExplorerTab {
  return explorerTabs.some((item) => item.id === tab)
}
export type ExplorerSelection = {
  tab: WarExplorerTab
  q: string
  filter: string
  sort: string
  page: number
  war: string
}

export function explorerSelection(
  params: Pick<URLSearchParams, 'get'>
): ExplorerSelection {
  const tab =
    explorerTabs.find((t) => t.id === params.get('tab')) ?? explorerTabs[0]
  const filter = params.get('filter') ?? ''
  const sort = params.get('sort') ?? ''
  const source = params.get('page') ?? ''
  const page = /^\d+$/.test(source) ? Number(source) : 0
  return {
    tab: tab.id,
    q: params.get('q')?.trim() ?? '',
    filter: tab.choices.some(([key]) => key === filter) ? filter : '',
    sort: tab.orders.some(([key]) => key === sort) ? sort : '',
    page: Number.isSafeInteger((page + 1) * pageSize) ? page : 0,
    war: tab.id === 'matches' ? '' : (params.get('war') ?? '')
  }
}

export function explorerHref(
  current: Pick<URLSearchParams, 'toString'>,
  selection: ExplorerSelection
) {
  const params = new URLSearchParams(current.toString())
  for (const [key, value] of Object.entries(selection)) {
    if (!value || (key === 'tab' && value === 'matches')) params.delete(key)
    else params.set(key, String(value))
  }
  return '/war-explorer' + (params.size ? '?' + params.toString() : '')
}

export function buildZoneSearchClauses(search: string) {
  const needle = search.toLowerCase()
  return [
    'zone_type.ilike.' + JSON.stringify(battleSearchPattern(search)),
    ...KNOWN_ZONE_TYPES.filter((key) =>
      [zoneDisplayName(key), zoneShortName(key)].some((name) =>
        name.toLowerCase().includes(needle)
      )
    ).map((key) => 'zone_type.eq.' + key)
  ].join(',')
}
export function searchClauses(term: string) {
  const value = JSON.stringify(battleSearchPattern(term))
  return ['player_name', 'defender_player_name', 'attacker_guild_name']
    .map((key) => key + '.ilike.' + value)
    .join(',')
}

type Points = { score_earned: number | null; is_guild_member: boolean }
export function zoneScores(attempts: readonly Points[], guild: boolean) {
  let score = 0,
    recorded = 0,
    count = 0
  for (const attempt of attempts) {
    if (attempt.is_guild_member !== guild) continue
    count++
    if (attempt.score_earned != null) {
      score += attempt.score_earned
      recorded++
    }
  }
  return { score: recorded ? score : null, recorded, count }
}

export function playerLabel(player: string | null) {
  const name = player?.trim()
  return !name || /^(?:unknown|[0-9a-f-]{18,})$/i.test(name)
    ? 'Unknown player'
    : name
}
export function opponent(match: WarMatch) {
  if (knownOpponent(match) && !isGuildUuid(match.opponent_guild_name))
    return formatGuildDisplayLabel({ display_name: match.opponent_guild_name })
  return match.opponent_guild_code && !isGuildUuid(match.opponent_guild_code)
    ? formatGuildDisplayLabel({ guild_code: match.opponent_guild_code })
    : 'Unknown opponent'
}
export function resultLabel(status: string, result?: string | null) {
  const value =
    (status === 'completed' && result ? result : status) || 'Pending'
  return value.charAt(0).toUpperCase() + value.slice(1).replaceAll('_', ' ')
}
function distance(match: WarMatch) {
  return match.war_status === 'completed' &&
    match.guild_score != null &&
    match.opponent_score != null
    ? Math.abs(match.guild_score - match.opponent_score)
    : Infinity
}
// Matches are small and double as the shared selector for the paged detail reads.
export function matchPage(
  matches: WarMatch[],
  { q, page, sort, filter }: ExplorerSelection
) {
  const needle = q.toLowerCase()
  const rows = matches.filter((row) => {
    if (
      filter &&
      resultLabel(row.war_status, row.war_result).toLowerCase() !== filter
    )
      return false
    return (
      !needle ||
      opponent(row).toLowerCase().includes(needle) ||
      (!isGuildUuid(row.opponent_guild_code) &&
        row.opponent_guild_code?.toLowerCase().includes(needle))
    )
  })
  if (sort === 'score')
    rows.sort((a, b) => (b.guild_score ?? -1) - (a.guild_score ?? -1))
  if (sort === 'old')
    rows.sort(
      (a, b) =>
        (a.war_start_date ? Date.parse(a.war_start_date) : Infinity) -
        (b.war_start_date ? Date.parse(b.war_start_date) : Infinity)
    )
  if (sort === 'close') rows.sort((a, b) => distance(a) - distance(b))
  return {
    tab: 'matches' as const,
    rows: rows.slice(page * pageSize, (page + 1) * pageSize),
    count: rows.length
  }
}

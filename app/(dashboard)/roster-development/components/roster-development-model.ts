import type { AnalyzeRosterResult } from '@/app/lib/roster-development/analysis'

export interface RosterReport extends AnalyzeRosterResult {
  guild_code: string
  season: string | null
  hero_icons: Record<string, string>
  warnings: string[]
  summary: {
    members_total: number
    members_with_roster: number
    members_with_api_key: number
    roster_coverage_pct: number
    hero_count: number
    missing_heroes: number
    meta_teams_analyzed: number
    roster_complete: boolean
    partial_roster: boolean
  }
}

export class RosterAccessError extends Error {}

export async function fetchReport(
  guild: string,
  season: string,
  signal: AbortSignal
) {
  const url =
    '/api/roster-development/analysis' +
    (season ? '?' + new URLSearchParams({ season }) : '')
  const response = await fetch(url, { signal, cache: 'no-store' })
  if (response.status === 401 || response.status === 403)
    throw new RosterAccessError()
  if (!response.ok) throw new Error('Report unavailable')
  const data: RosterReport = await response.json()
  if (data.guild_code !== guild || (season && season !== data.season))
    throw new Error('Roster selection changed')
  return data
}

export const sections = [
  { id: 'gaps', label: 'Gap Analysis' },
  { id: 'members', label: 'Member Analysis' },
  { id: 'development', label: 'Development' },
  { id: 'compositions', label: 'Compositions' }
] as const
export type Selection = { unit?: string; boss?: string }
const number = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 })
export const damage = (value: number | null) =>
  value == null ? '—' : number.format(value)
export const field =
  'min-h-11 min-w-0 max-w-full rounded-lg border border-(--card-border) bg-(--dropdown-bg-solid) px-3 text-sm text-primary-wh40k'
export const smallLink =
  'inline-flex min-h-11 items-center justify-center gap-2 rounded-lg px-2 text-sm font-semibold text-(--accent) hover:underline'

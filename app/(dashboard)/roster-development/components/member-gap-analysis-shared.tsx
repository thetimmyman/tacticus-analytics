'use client'

import {
  CircleDashed,
  CheckCircle2,
  HelpCircle,
  AlertCircle,
  CircleDot
} from 'lucide-react'
import type { RosterStrengthScore } from '@/app/lib/services/strength-precedence'

export type PrimarySource = 'playbook' | 'global_thresholds'

export type ScoreStatus = 'optimal' | 'strong' | 'suitable' | 'weak'

export type MemberStatus = ScoreStatus | 'no-roster' | 'no-requirements'

export type ScoreSource =
  | 'playbook_guild'
  | 'playbook_cluster'
  | 'playbook_global'
  | 'global_thresholds'

export interface TargetScore {
  target_id: string
  target_name: string
  score: number
  status: ScoreStatus
  coach_highlight: boolean
  source: ScoreSource
  details: RosterStrengthScore | null
}

export interface MemberGapData {
  player_id: string
  display_name: string
  has_roster: boolean
  has_api_key: boolean
  roster_count: number
  machine_count?: number
  lookup_limited?: boolean
  overall_score: number | null
  performance_vs_guild_avg: number | null
  status: MemberStatus
  target_scores: TargetScore[]
}

export interface MemberGapsResponse {
  guild_code: string
  season: string
  members: MemberGapData[]
  targets_analyzed: Array<{ target_id: string; target_name: string }>
  targets_label: string
  coach_mode: boolean
  active_source: PrimarySource | null
  performance_unavailable?: boolean
  benchmark_stage?: string | null
  tiers?: { optimal: number; strong: number; suitable: number }
}

export interface ScoringConfig {
  primary_source: PrimarySource
  strength_target_rarity_set: string | null
  tier_optimal_pct: number
  tier_strong_pct: number
  tier_suitable_pct: number
}

export interface ScoringConfigResponse {
  guild_code: string
  updated_at: string | null
  configured_stage: string | null
  config: ScoringConfig
  available_rarity_sets: string[]
  default_rarity_set: string | null
  can_edit: boolean
}

export type SortField =
  'name' | 'score' | 'status' | 'roster_count' | 'performance'
export type SortDirection = 'asc' | 'desc'
// Own key literal for the unsortable Targets column keeps DataTable keys unique.
export type MemberGapColumnKey = SortField | 'targets'
export type StatusFilter = 'all' | MemberStatus

export const SOURCE_LABELS: Record<PrimarySource, string> = {
  playbook: 'Boss Playbooks',
  global_thresholds: 'Global thresholds'
}
export const SOURCE_BADGES: Record<ScoreSource, string> = {
  playbook_guild: 'Guild playbook',
  playbook_cluster: 'Cluster playbook',
  playbook_global: 'Global playbook',
  global_thresholds: 'Global thresholds'
}
export const STATUS = {
  weak: { label: 'Weak', icon: AlertCircle, tone: 'text-(--danger)' },
  suitable: {
    label: 'Suitable',
    icon: CircleDashed,
    tone: 'text-secondary-wh40k'
  },
  strong: { label: 'Strong', icon: CircleDot, tone: 'text-(--accent)' },
  optimal: { label: 'Optimal', icon: CheckCircle2, tone: 'text-(--success)' },
  'no-roster': {
    label: 'No roster',
    icon: HelpCircle,
    tone: 'text-secondary-wh40k'
  },
  'no-requirements': {
    label: 'No targets',
    icon: HelpCircle,
    tone: 'text-secondary-wh40k'
  }
}
export const statuses = Object.keys(STATUS) as MemberStatus[]

export function StatusBadge({ status }: { status: MemberStatus }) {
  const { label, icon: Icon, tone } = STATUS[status]
  return (
    <span className="inline-flex min-w-0 items-center gap-1.5 text-xs font-semibold text-primary-wh40k">
      <Icon aria-hidden className={'size-4 shrink-0 ' + tone} />
      {label}
    </span>
  )
}
export function ScoreDisplay({ score }: { score: number | null }) {
  return score === null ? (
    <span className="text-secondary-wh40k">—</span>
  ) : (
    <span className="inline-grid min-w-14 gap-1 text-left text-sm font-semibold tabular-nums text-primary-wh40k">
      {score}%
      <span
        className="h-1.5 overflow-hidden rounded-full bg-(--card-border)"
        aria-hidden
      >
        <span
          className="block h-full rounded-full bg-(--accent)"
          style={{ width: score + '%' }}
        />
      </span>
    </span>
  )
}
export function performanceLabel(value: number | null) {
  return value === null ? '—' : (value > 0 ? '+' : '') + value + '%'
}
export function rosterLabel(member: MemberGapData) {
  if (!member.has_roster)
    return member.lookup_limited
      ? 'Read limit'
      : member.has_api_key
        ? 'Unread'
        : 'Unlinked'
  return (
    String(member.roster_count) +
    ' heroes' +
    (member.machine_count
      ? ' · ' +
        member.machine_count +
        (member.machine_count === 1 ? ' machine' : ' machines')
      : '')
  )
}
export const reportKey = (guild: string) =>
  ['roster-development', 'members', guild] as const
export type FormFields = { [K in keyof ScoringConfig]: string }
export type RuleDraft = {
  guild: string
  version: string | null
  changes: Partial<FormFields>
}

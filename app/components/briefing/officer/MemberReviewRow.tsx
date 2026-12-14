'use client'

/** One "People to review" row with its bucket's metric; clicking selects the member. */

import { AlertTriangle, Coins, Award, ChevronRight } from 'lucide-react'
import { cn } from '@tacticus/ui-kit'
import { formatNumber } from '@tacticus/app-core/formatters'
import {
  SwapChips,
  ConfidenceBadge
} from '@/app/components/briefing/officer/SwapChips'
import { getBossDisplayName } from '@/app/lib/resolvers/boss-identity'
import type {
  MemberSignalRow,
  MemberClassification
} from '@/app/lib/officer-briefing/types'

interface MemberReviewRowProps {
  row: MemberSignalRow
  selected: boolean
  onSelect: (displayName: string, button: HTMLButtonElement) => void
}

function formatPct(value: number | null | undefined): string {
  if (value == null) return '—'
  const rounded = Math.round(value)
  // True minus glyph so negatives read as a signal, not a hyphen.
  return rounded >= 0 ? `+${rounded}%` : `−${Math.abs(rounded)}%`
}

function fmtK(n: number | null | undefined): string {
  if (n == null) return '—'
  if (Math.abs(n) >= 1_000_000) return `${(n / 1_000_000).toFixed(2)}M`
  if (Math.abs(n) >= 1_000) return `${Math.round(n / 1000)}K`
  return `${Math.round(n)}`
}

interface BadgeDef {
  label: string
  color: string
}

/** Needs-review badge; null for recognition rows, generic "NEEDS SUPPORT" when unenriched. */
function badgeFor(row: MemberSignalRow): BadgeDef | null {
  if (row.bucket === 'recognition') return null
  if (row.bucket === 'token_risk') return null

  const classification: MemberClassification | null | undefined =
    row.classification
  switch (classification) {
    case 'needs_support_wrong_team':
      return { label: 'Team upgrade', color: 'var(--accent)' }
    case 'needs_support_correct_team':
      return { label: 'Execution review', color: 'var(--info)' }
    case 'doing_great':
      return { label: 'Watch', color: 'var(--success)' }
    default:
      return { label: 'Needs support', color: 'var(--warning)' }
  }
}

interface BucketMetric {
  text: string
  color: string
  icon: React.ReactNode
  hint: string | null
}

function metricFor(row: MemberSignalRow): BucketMetric {
  switch (row.bucket) {
    case 'recognition':
      return {
        text: formatPct(
          row.targetScore != null ? (row.targetScore - 1) * 100 : null
        ),
        color: 'var(--success)',
        icon: <Award className="h-3.5 w-3.5" aria-hidden />,
        hint: 'vs target'
      }
    case 'token_risk':
      return {
        text:
          row.estimatedCapWaste != null
            ? `~${formatNumber(row.estimatedCapWaste, 0)} tokens lost`
            : 'cap risk',
        color: 'var(--info)',
        icon: <Coins className="h-3.5 w-3.5" aria-hidden />,
        hint: 'projected if cap-bound'
      }
    case 'team_upgrade': {
      // The independent swap-engine list uses the roster-adjusted metric.
      const hasRosterAdj = row.rosterAdjustedPct != null
      return {
        text: formatPct(
          hasRosterAdj ? row.rosterAdjustedPct : row.worstVsGuildPct
        ),
        color:
          row.classification === 'needs_support_wrong_team'
            ? 'var(--accent)'
            : row.classification === 'needs_support_correct_team'
              ? 'var(--info)'
              : 'var(--warning)',
        icon: <AlertTriangle className="h-3.5 w-3.5" aria-hidden />,
        hint: hasRosterAdj ? 'vs team estimate' : 'vs guild average'
      }
    }
    case 'needs_review':
    default:
      // The route only adds needs_review rows below NEEDS_REVIEW_TARGET, so targetScore is set.
      return {
        text: formatPct(
          row.targetScore != null ? (row.targetScore - 1) * 100 : null
        ),
        color: 'var(--warning)',
        icon: <AlertTriangle className="h-3.5 w-3.5" aria-hidden />,
        hint: 'vs target'
      }
  }
}

export function MemberReviewRow({
  row,
  selected,
  onSelect
}: MemberReviewRowProps) {
  const metric = metricFor(row)
  const badge = badgeFor(row)
  const isCoachingRow =
    row.bucket === 'needs_review' || row.bucket === 'team_upgrade'
  const upside =
    isCoachingRow && row.readyNowUpside != null && row.readyNowUpside > 0
      ? row.readyNowUpside
      : null
  // Count the worst-signal boss's own attacks (the % basis), not the member total.
  const attackCount =
    isCoachingRow && row.worstBattleCount != null
      ? row.worstBattleCount
      : row.battleCount

  return (
    <button
      type="button"
      onClick={(event) => onSelect(row.displayName, event.currentTarget)}
      aria-pressed={selected}
      className={cn(
        'group w-full space-y-1 rounded-lg border px-2.5 py-2 text-left transition-colors [overflow-wrap:anywhere] hover:border-(--accent) hover:bg-(--hover-bg)',
        selected
          ? 'border-(--accent) bg-(--hover-bg)'
          : 'border-(--card-border)'
      )}
    >
      <span className="flex items-start justify-between gap-2">
        <span className="min-w-0 text-sm font-semibold text-primary-wh40k">
          {row.displayName}
        </span>
        <span className="inline-flex shrink-0 items-center gap-1 text-sm font-bold tabular-nums text-primary-wh40k">
          <span style={{ color: metric.color }}>{metric.icon}</span>
          {metric.text}
          <ChevronRight
            className="size-4 text-secondary-wh40k group-hover:text-primary-wh40k"
            aria-hidden
          />
        </span>
      </span>
      <span className="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-xs text-secondary-wh40k">
        {badge && (
          <span className="inline-flex items-center gap-1 rounded border border-(--card-border) px-1.5 py-0.5 font-medium text-primary-wh40k">
            <span
              aria-hidden
              className="size-1.5 shrink-0 rounded-full"
              style={{ backgroundColor: badge.color }}
            />
            {badge.label}
          </span>
        )}
        {isCoachingRow && row.worstBossName && (
          <span>{getBossDisplayName(row.worstBossName)} ·</span>
        )}
        <span>
          {formatNumber(attackCount, 0)} attack{attackCount === 1 ? '' : 's'}
        </span>
        <span className="ml-auto">{metric.hint}</span>
      </span>
      {row.strongStreak != null && row.strongStreak > 1 && (
        <span className="block text-xs font-medium text-primary-wh40k">
          {row.strongStreak} strong attacks in a row
        </span>
      )}
      {upside != null && (
        <span className="block text-xs font-semibold text-primary-wh40k">
          +{fmtK(upside)} estimated per attack
        </span>
      )}
      {isCoachingRow && row.swaps && row.swaps.length > 0 && (
        <span className="flex flex-wrap items-center gap-2">
          <SwapChips swaps={row.swaps} />
          {row.confidence && <ConfidenceBadge confidence={row.confidence} />}
        </span>
      )}
    </button>
  )
}

'use client'
import { Users, ArrowUpRight } from 'lucide-react'
import { Panel } from '@tacticus/ui-kit'
import { formatNumber } from '@tacticus/app-core/formatters'
import { MemberReviewRow } from './MemberReviewRow'
import type { BriefingFilter } from './FilterChips'
import type { MemberSignalRow } from '@/app/lib/officer-briefing/types'

function dedupeByName(rows: MemberSignalRow[]): MemberSignalRow[] {
  const seen = new Set<string>()
  const out: MemberSignalRow[] = []
  for (const r of rows) {
    if (seen.has(r.displayName)) continue
    seen.add(r.displayName)
    out.push(r)
  }
  return out
}

export interface DisplayBuckets {
  needsSupport: MemberSignalRow[]
  teamUpgrades: MemberSignalRow[]
  doingGreat: MemberSignalRow[]
  all: MemberSignalRow[]
}

/**
 * Single source of the review queues: Needs support =
 * every below-expectation case; Team upgrades = fieldable upside but not
 * needs-review; Doing great = recognition.
 */
export function computeDisplayBuckets(
  needsReview: MemberSignalRow[],
  teamUpgrades: MemberSignalRow[],
  recognition: MemberSignalRow[]
): DisplayBuckets {
  const needsReviewNames = new Set(needsReview.map((r) => r.displayName))
  const teamUpgradesDisjoint = teamUpgrades.filter(
    (t) => !needsReviewNames.has(t.displayName)
  )
  return {
    needsSupport: needsReview,
    teamUpgrades: teamUpgradesDisjoint,
    doingGreat: recognition,
    all: dedupeByName([...needsReview, ...teamUpgradesDisjoint, ...recognition])
  }
}

function queueSummary(filter: BriefingFilter, rows: MemberSignalRow[]) {
  if (!rows.length) return 'No members in this group.'
  if (filter === 'teamUpgrades') {
    const gain = rows.reduce((sum, row) => sum + (row.readyNowUpside ?? 0), 0)
    const largest = rows.reduce(
      (max, row) => Math.max(max, Math.abs(row.rosterAdjustedPct ?? 0)),
      0
    )
    if (gain > 0)
      return (
        '+' +
        formatNumber(gain, 1) +
        ' estimated damage with available teams' +
        (largest ? ' · Largest gap ' + Math.round(largest) + '%' : '')
      )
    return 'Compare teams using characters already available.'
  }
  if (filter === 'doingGreat')
    return 'Recognize members who exceeded their targets.'
  return 'Ranked by impact, confidence and urgency.'
}

export function PeopleToReviewList({
  filter,
  rows,
  selectedMember,
  onSelectMember
}: {
  filter: BriefingFilter
  rows: MemberSignalRow[]
  selectedMember: string | null
  onSelectMember: (member: string, button: HTMLButtonElement) => void
}) {
  return (
    <Panel aria-label="People to review">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-x-2">
        <h2 className="flex items-center gap-2 text-sm font-semibold text-primary-wh40k">
          <Users className="size-4 text-(--accent)" aria-hidden />
          People to review
        </h2>
        <p role="status" className="text-xs text-secondary-wh40k">
          <span className="sr-only">{rows.length} members. </span>
          {queueSummary(filter, rows)}
        </p>
      </div>
      {rows.length > 0 ? (
        <ul className="space-y-1.5">
          {rows.map((row) => (
            <li key={row.displayName}>
              <MemberReviewRow
                row={row}
                selected={row.displayName === selectedMember}
                onSelect={onSelectMember}
              />
            </li>
          ))}
        </ul>
      ) : (
        <p className="py-3 text-sm text-secondary-wh40k">
          Choose another group or open the guild roster.
        </p>
      )}
      <a
        href="/guild-management/members"
        className="mt-1 inline-flex min-h-11 items-center gap-1 text-xs font-semibold text-primary-wh40k hover:underline"
      >
        Open all members{' '}
        <ArrowUpRight className="size-4 text-(--accent)" aria-hidden />
      </a>
    </Panel>
  )
}

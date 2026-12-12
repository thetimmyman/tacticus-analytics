'use client'

import { useMemo, useState } from 'react'
import { Loader2, Pencil } from 'lucide-react'
import {
  RadixDropdownMenu,
  RadixDropdownMenuTrigger,
  RadixDropdownMenuContent,
  RadixDropdownMenuCheckboxItem,
  RadixDropdownMenuLabel,
  RadixDropdownMenuSeparator
} from '@tacticus/ui-kit/radix-dropdown'
import { extractErrorMessage as extractErrorEnvelope } from '@/app/lib/utils/error-message'

// Writes `source='leader_override'` rows: empty/self/auto → POST, leader_override → DELETE,
// so removing a 'self' row takes two clicks.

export interface MetaTeamOption {
  id: string
  team_name: string
  description: string | null
}

export interface PlayerMetaRoleRow {
  id: string
  user_id: string
  meta_team_id: string
  source: 'self' | 'leader_override' | 'auto' | 'manual'
}

interface LeaderRoleOverrideCellProps {
  targetUserId: string | null
  targetDisplayName: string | null
  metaTeamOptions: MetaTeamOption[]
  rows: PlayerMetaRoleRow[]
  canEdit: boolean
  onChange: (newRows: PlayerMetaRoleRow[]) => void
}

const extractErrorMessage = (body: unknown, status: number): string =>
  extractErrorEnvelope(body, `Request failed (${status})`)

const SOURCE_LABEL = {
  self: 'self',
  leader_override: 'leader',
  auto: 'auto',
  manual: 'manual'
}
export function LeaderRoleOverrideCell({
  targetUserId,
  targetDisplayName,
  metaTeamOptions,
  rows,
  canEdit,
  onChange
}: LeaderRoleOverrideCellProps) {
  const [pendingTeamId, setPendingTeamId] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [open, setOpen] = useState(false)

  const teamMap = useMemo(() => {
    const m = new Map<string, MetaTeamOption>()
    metaTeamOptions.forEach((t) => m.set(t.id, t))
    return m
  }, [metaTeamOptions])

  const rowByTeamId = useMemo(() => {
    const m = new Map<string, PlayerMetaRoleRow>()
    rows.forEach((r) => m.set(r.meta_team_id, r))
    return m
  }, [rows])

  const sortedRows = useMemo(() => {
    return [...rows].sort((a, b) => {
      const an = teamMap.get(a.meta_team_id)?.team_name ?? a.meta_team_id
      const bn = teamMap.get(b.meta_team_id)?.team_name ?? b.meta_team_id
      return an.localeCompare(bn, 'en-US')
    })
  }, [rows, teamMap])

  if (!targetUserId) {
    return <span className="text-xs text-secondary-wh40k">Unclaimed</span>
  }

  const handleToggle = async (team: MetaTeamOption) => {
    if (pendingTeamId !== null) return
    const currentRow = rowByTeamId.get(team.id) ?? null
    setPendingTeamId(team.id)
    setError(null)

    // Optimistic: compute the expected rows up front; replay the prior rows on failure.
    const isDelete = currentRow?.source === 'leader_override'
    const prevRows = rows
    let optimisticNext: PlayerMetaRoleRow[]
    if (isDelete) {
      optimisticNext = rows.filter((r) => r.meta_team_id !== team.id)
    } else {
      const stub: PlayerMetaRoleRow = {
        id: currentRow?.id ?? `optimistic-${team.id}`,
        user_id: targetUserId,
        meta_team_id: team.id,
        source: 'leader_override'
      }
      const others = rows.filter((r) => r.meta_team_id !== team.id)
      optimisticNext = [...others, stub]
    }
    onChange(optimisticNext)

    try {
      let res: Response
      if (isDelete) {
        const params = new URLSearchParams({
          user_id: targetUserId,
          meta_team_id: team.id,
          source: 'leader_override'
        })
        res = await fetch(`/api/player-meta-roles?${params.toString()}`, {
          method: 'DELETE'
        })
      } else {
        res = await fetch('/api/player-meta-roles', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            user_id: targetUserId,
            meta_team_id: team.id,
            source: 'leader_override'
          })
        })
      }
      const body = await res.json().catch(() => null)
      if (!res.ok) {
        onChange(prevRows)
        setError(extractErrorMessage(body, res.status))
        return
      }

      if (!isDelete && body && body.row) {
        const real = body.row as PlayerMetaRoleRow
        onChange([
          ...optimisticNext.filter((r) => r.meta_team_id !== team.id),
          real
        ])
      }
    } catch (err) {
      onChange(prevRows)
      setError(err instanceof Error ? err.message : 'Save failed')
    } finally {
      setPendingTeamId(null)
    }
  }

  return (
    <div className="text-xs space-y-1">
      <div className="flex flex-wrap items-center gap-1">
        {sortedRows.length === 0 ? (
          <span className="text-secondary-wh40k">None</span>
        ) : (
          sortedRows.map((r) => {
            const team = teamMap.get(r.meta_team_id)
            const source = SOURCE_LABEL[r.source] ?? 'manual'
            return (
              <span
                key={r.id}
                className="inline-flex max-w-full flex-wrap items-center gap-1 rounded-lg border border-(--card-border) bg-(--hover-bg) px-2 py-1 text-xs text-primary-wh40k"
              >
                <span className="min-w-0 wrap-anywhere">
                  {team?.team_name ?? 'Unlisted team'}
                </span>
                <span className="text-secondary-wh40k">({source})</span>
              </span>
            )
          })
        )}

        {canEdit && (
          <RadixDropdownMenu open={open} onOpenChange={setOpen}>
            <RadixDropdownMenuTrigger asChild>
              <button
                type="button"
                className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-(--card-border) px-3 text-sm font-semibold text-primary-wh40k hover:bg-(--hover-bg)"
                aria-label={`Edit Herald roles for ${targetDisplayName ?? 'member'}`}
              >
                <Pencil className="h-3 w-3" />
                Edit
              </button>
            </RadixDropdownMenuTrigger>
            <RadixDropdownMenuContent
              align="start"
              className="max-h-[min(24rem,var(--radix-dropdown-menu-content-available-height))] w-64 max-w-[calc(100vw-1rem)] overflow-y-auto! overscroll-contain"
            >
              <RadixDropdownMenuLabel>
                Herald roles for {targetDisplayName ?? 'member'}
              </RadixDropdownMenuLabel>
              <RadixDropdownMenuSeparator />
              {metaTeamOptions.length === 0 ? (
                <div className="px-3 py-2 text-xs italic text-secondary-wh40k">
                  No meta teams configured.
                </div>
              ) : (
                metaTeamOptions.map((team) => {
                  const row = rowByTeamId.get(team.id) ?? null
                  const checked = row !== null
                  const isPending = pendingTeamId === team.id
                  const sourceLabel = row
                    ? (SOURCE_LABEL[row.source] ?? row.source)
                    : null
                  return (
                    <RadixDropdownMenuCheckboxItem
                      key={team.id}
                      checked={checked}
                      onSelect={(e) => {
                        // Stay open across multi-select toggles.
                        e.preventDefault()
                        void handleToggle(team)
                      }}
                      className="min-h-11"
                      disabled={pendingTeamId !== null}
                    >
                      <div className="flex w-full items-center justify-between gap-2">
                        <span className="truncate">{team.team_name}</span>
                        {isPending ? (
                          <Loader2 className="h-3 w-3 animate-spin" />
                        ) : sourceLabel ? (
                          <span className="text-xs text-secondary-wh40k">
                            {sourceLabel}
                          </span>
                        ) : null}
                      </div>
                    </RadixDropdownMenuCheckboxItem>
                  )
                })
              )}
            </RadixDropdownMenuContent>
          </RadixDropdownMenu>
        )}
      </div>

      {error && (
        <div role="alert" className="text-sm text-primary-wh40k">
          {error}
        </div>
      )}
    </div>
  )
}

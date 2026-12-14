'use client'

import { useRef } from 'react'
import { Search, X } from 'lucide-react'
import { cn, Panel } from '@tacticus/ui-kit'
import { formatGuildDisplayLabel } from '@/app/lib/format/guild'
import type { UserDataContext } from '@/app/lib/utils/data-access'
import type { ScoringMode, ScoringPresentation } from './types'

interface OverallLeaderboardControlsProps {
  onReset?: () => void
  tokenProxy?: boolean
  loading?: boolean
  season: string
  context: UserDataContext
  contextGuildLabel: string
  totalPlayers: number
  scoring: ScoringPresentation
  searchTerm: string
  selectedGuild: string
  uniqueGuilds: string[]
  guildLabels: Record<string, string>
  onScoringModeChange: (mode: ScoringMode) => void
  onSearchChange: (value: string) => void
  onGuildChange: (guild: string) => void
}

export function OverallLeaderboardControls({
  season,
  onReset,
  tokenProxy,
  loading,
  context,
  contextGuildLabel,
  totalPlayers,
  scoring,
  searchTerm,
  selectedGuild,
  uniqueGuilds,
  guildLabels,
  onScoringModeChange,
  onSearchChange,
  onGuildChange
}: OverallLeaderboardControlsProps) {
  const search = useRef<HTMLInputElement>(null)
  const active = selectedGuild !== 'all' || searchTerm !== ''
  const modes = [
    {
      key: 'battle',
      label: 'Battle Weighted',
      available: true,
      selected: !scoring.isTokenModeActive
    },
    {
      key: 'token-max',
      label: 'Token Weighted (Max)',
      available: scoring.tokenMaxAvailable,
      selected:
        scoring.isTokenModeActive && scoring.tokenWeightingMode === 'max'
    },
    {
      key: 'token-average',
      label: 'Token Weighted (Avg)',
      available: scoring.tokenAverageAvailable,
      selected:
        scoring.isTokenModeActive && scoring.tokenWeightingMode === 'average'
    }
  ] as const
  return (
    <Panel aria-label="Leaderboard controls">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <h2 className="text-sm font-semibold text-primary-wh40k wrap-anywhere">
            {context.accessLevel === 'cluster'
              ? context.clusterCode + ' Cluster'
              : context.guildLabel || contextGuildLabel || 'Guild'}{' '}
            · Season {season}
          </h2>
          <p className="text-xs text-secondary-wh40k" role="status">
            {loading
              ? 'Loading standings…'
              : totalPlayers +
                ' ' +
                (totalPlayers === 1 ? 'result' : 'results')}
          </p>
        </div>
        <div
          role="group"
          aria-label="Scoring basis"
          className="grid w-full grid-cols-3 gap-0.5 rounded-lg border border-(--card-border) bg-(--surface-well) p-0.5 sm:w-auto sm:min-w-80"
        >
          {modes.map((mode) => (
            <button
              key={mode.key}
              type="button"
              onClick={() => onScoringModeChange(mode.key)}
              aria-pressed={mode.selected}
              disabled={!mode.available}
              title={mode.label}
              className={cn(
                'min-h-11 min-w-0 rounded-md border px-1 text-xs transition-colors sm:px-3 lg:text-sm disabled:cursor-not-allowed disabled:opacity-60',
                mode.selected
                  ? 'border-[color-mix(in_srgb,var(--accent)_40%,var(--card-border))] bg-(--card-bg) font-bold text-primary-wh40k shadow-[inset_0_-2px_0_var(--accent)]'
                  : 'border-transparent font-medium text-secondary-wh40k enabled:hover:inset-ring-1 enabled:hover:text-primary-wh40k'
              )}
            >
              {mode.label}
            </button>
          ))}
        </div>
      </div>
      {!loading && (
        <p className="mt-1.5 text-xs text-secondary-wh40k">
          {scoring.statusMessage}{' '}
          {scoring.isTokenModeActive && (
            <>
              {tokenProxy && 'Battle count estimates token use. '}History uses
              battle ranks.
            </>
          )}
        </p>
      )}
      <div className="mt-2 grid min-w-0 grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)] gap-1.5 sm:flex sm:items-center sm:gap-2">
        <label className="relative min-w-0 sm:flex-1">
          <span className="sr-only">Search players</span>
          <Search
            className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-secondary-wh40k"
            aria-hidden
          />
          <input
            ref={search}
            type="search"
            placeholder="Find player"
            value={searchTerm}
            onChange={(e) => onSearchChange(e.target.value)}
            className="h-11 w-full min-w-0 rounded-lg border border-(--card-border) bg-(--input-bg) pl-8 pr-1.5 text-base text-(--input-text) placeholder:text-secondary-wh40k sm:text-sm"
          />
        </label>
        <select
          aria-label="Filter by guild"
          value={selectedGuild}
          onChange={(e) => onGuildChange(e.target.value)}
          className="h-11 min-w-0 max-w-full rounded-lg border border-(--card-border) bg-(--input-bg) px-1.5 text-base text-(--input-text) sm:w-52 sm:text-sm"
        >
          <option value="all">All guilds</option>
          {uniqueGuilds.map((guild) => (
            <option key={guild} value={guild}>
              {guildLabels[guild] ?? formatGuildDisplayLabel(null, guild)}
            </option>
          ))}
        </select>
        {active && onReset && (
          <button
            type="button"
            onClick={() => {
              onReset()
              search.current?.focus()
            }}
            className="col-span-full inline-flex min-h-11 items-center justify-center gap-1 rounded-lg border border-(--card-border) px-2 text-sm text-primary-wh40k hover:bg-(--hover-bg)"
          >
            <X aria-hidden className="size-4" />
            Reset filters
          </button>
        )}
      </div>
    </Panel>
  )
}

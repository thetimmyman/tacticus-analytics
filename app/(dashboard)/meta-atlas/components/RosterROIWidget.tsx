'use client'

import Link from 'next/link'
import { useState } from 'react'
import { ArrowDown, Users } from 'lucide-react'
import { Button, Panel } from '@tacticus/ui-kit'
import { formatNumber } from '@tacticus/app-core/formatters'
import { getBossDisplayName } from '@/app/lib/resolvers/boss-identity'
import type { RosterRoiEntry } from '../types'
import { resolveHeroMapping, type HeroMapping } from '../utils/hero-mapping'
import type { SeasonTeam } from '../utils/team-ideas'

export type RetryAction = { retry: () => unknown; refreshing: boolean }
const actionClass = 'min-h-11 gap-1 text-sm'

export function RosterROIWidget({
  entries,
  isLoading,
  heroMappings,
  onSelectBoss,
  hasRoster,
  rosterLoading,
  rosterError,
  message,
  historyError,
  ideasError,
  currentTeamsLookup,
  visibleFights
}: {
  entries: RosterRoiEntry[]
  isLoading: boolean
  heroMappings: Map<string, HeroMapping>
  onSelectBoss: (boss: string, stage?: string | null) => void
  hasRoster: boolean
  rosterLoading?: boolean
  rosterError?: RetryAction
  historyError?: RetryAction
  ideasError?: RetryAction
  currentTeamsLookup: Record<string, SeasonTeam>
  message?: string
  visibleFights: Set<string>
}) {
  const [more, setMore] = useState(false)
  const error = rosterError ?? historyError ?? ideasError
  const busy = rosterLoading || isLoading
  const list = more ? entries : entries.slice(0, 3)
  const showIdeas = hasRoster && entries.length > 0
  const settings = (
    <Link
      className="inline-flex min-h-11 items-center gap-1 font-medium text-(--accent) underline underline-offset-4"
      href="/profile#api-key"
    >
      Check API key
    </Link>
  )

  return (
    <Panel
      className="max-sm:[&>div:first-child]:items-center max-sm:[&>div:first-child]:grid max-sm:[&>div:first-child]:grid-cols-[minmax(0,1fr)_auto]"
      title="Roster priorities"
      headingLevel={2}
      flush
      meta={showIdeas ? 'Ranked by boss count' : undefined}
      actions={
        showIdeas && entries.length > 3 ? (
          <Button
            variant="outline"
            className={actionClass}
            aria-expanded={more}
            onClick={() => setMore(!more)}
          >
            {more ? 'Show top 3' : `Show all ${entries.length}`}
          </Button>
        ) : undefined
      }
    >
      {busy && !error && (
        <p role="status" className="p-(--kit-pad) text-sm text-secondary-wh40k">
          {rosterLoading
            ? 'Loading your roster…'
            : 'Checking your most-used teams…'}
        </p>
      )}
      {error && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-2 p-(--kit-pad) text-sm"
        >
          <div className="max-w-prose">
            {rosterError
              ? 'Your roster couldn’t load. You can still browse global teams.'
              : historyError
                ? 'Battle history couldn’t load. Plans can still use your roster.'
                : 'Roster priorities couldn’t load. Team plans are still available below.'}
            {rosterError && <div>{settings}</div>}
          </div>
          <Button
            variant="outline"
            disabled={error.refreshing}
            onClick={() => void error.retry()}
            className={actionClass}
          >
            {error.refreshing
              ? 'Retrying…'
              : rosterError
                ? 'Retry roster'
                : historyError
                  ? 'Retry history'
                  : 'Retry priorities'}
          </Button>
        </div>
      )}
      {!busy && !error && (!hasRoster || message || !entries.length) && (
        <div className="flex flex-wrap items-center justify-between gap-2 p-(--kit-pad) text-sm">
          <p>
            {!hasRoster
              ? 'Connect your roster to compare upgrade paths. The lineups below are global examples.'
              : message ||
                'No upgrades found for your most-used teams this season.'}
          </p>
          {!hasRoster && settings}
        </div>
      )}
      {showIdeas && (
        <>
          <ol className="grid gap-px border-b border-(--card-border) bg-(--card-border) sm:grid-cols-2 xl:grid-cols-3">
            {list.map((entry, index) => {
              const mapping = resolveHeroMapping(entry.hero_name, heroMappings)
              const name = mapping?.display_name || entry.hero_name
              return (
                <li
                  key={entry.hero_name}
                  className="min-w-0 bg-(--card-bg) px-(--kit-pad) py-1"
                >
                  <details className="group">
                    <summary className="min-h-11 cursor-pointer list-none rounded-md py-1.5 hover:bg-(--hover-bg) [&::-webkit-details-marker]:hidden">
                      <span className="flex items-center gap-2">
                        <span className="text-xs font-semibold text-secondary-wh40k tabular-nums">
                          #{index + 1}
                        </span>
                        {mapping?.web_icon_url ? (
                          <img
                            src={mapping.web_icon_url}
                            alt=""
                            className="size-10 shrink-0 rounded-lg border border-(--card-border) object-cover"
                          />
                        ) : (
                          <Users aria-hidden className="size-8 shrink-0" />
                        )}
                        <span className="min-w-0 flex-1 text-sm">
                          <span className="block font-semibold wrap-anywhere">
                            {name}
                          </span>
                          <span className="block text-xs text-secondary-wh40k">
                            {entry.investment_state === 'Locked'
                              ? 'Unlock'
                              : entry.investment_state === 'Invalid'
                                ? 'Missing data'
                                : 'Upgrade'}{' '}
                            · {entry.unlock_count}{' '}
                            {entry.unlock_count === 1 ? 'boss' : 'bosses'}
                          </span>
                        </span>
                        <span className="text-right text-xs text-secondary-wh40k">
                          <span className="block text-sm font-semibold text-(--accent) tabular-nums">
                            {entry.total_damage_gain > 0
                              ? '+' + formatNumber(entry.total_damage_gain)
                              : '—'}
                          </span>
                          Path gain
                        </span>
                        <ArrowDown
                          aria-hidden
                          className="size-4 shrink-0 text-(--accent) group-open:rotate-180"
                        />
                      </span>
                    </summary>
                    <div className="flex flex-wrap gap-1 pb-1">
                      {entry.bosses.map((boss) => {
                        const stage = currentTeamsLookup[boss]?.rarity_set
                        const visible = visibleFights.has(
                          stage ? stage + '|' + boss : boss
                        )
                        return (
                          <Button
                            key={boss}
                            variant="outline"
                            className={
                              actionClass +
                              ' h-auto whitespace-normal text-left wrap-anywhere'
                            }
                            onClick={() => onSelectBoss(boss, stage)}
                          >
                            {visible ? 'Go to' : 'Clear filters and find'}{' '}
                            {stage} {getBossDisplayName(boss)}
                          </Button>
                        )
                      })}
                    </div>
                  </details>
                </li>
              )
            })}
          </ol>
          <p className="px-(--kit-pad) py-2 text-xs leading-relaxed text-secondary-wh40k">
            Open a hero to see bosses. Estimated damage gain covers every swap
            in the path.
          </p>
        </>
      )}
    </Panel>
  )
}

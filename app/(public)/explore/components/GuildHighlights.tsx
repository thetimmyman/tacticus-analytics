'use client'
import { useEffect, useState } from 'react'
import { Button } from '@tacticus/ui-kit'
import { Crown } from 'lucide-react'
import type { Rarity } from '@tacticus/app-core/rarity-utils'
import { dbClient } from '@/app/lib/db/client'
import { isGuildUuid } from '@/app/lib/format/guild'
import { isVotlwChampion } from '../utils'
import { readHighlights } from '../public-snapshots'
import type { GuildData } from '../types'
import { DetailedBossHits } from './DetailedBossHits'

export type HighlightFilters = {
  selectedRarities: Rarity[]
  defaultRarities: Rarity[]
  customRarity?: boolean
  onRarityReset?: () => void
  onRefresh?: () => void
}

// Reopen and recheck the public view on each disclosure. Never carry a hit
// or player name over to a different snapshot on refresh.
export function GuildHighlights({
  guild,
  selectedRarities,
  defaultRarities,
  customRarity,
  onRarityReset,
  onRefresh
}: HighlightFilters & { guild: GuildData }) {
  const [retry, again] = useState(0)
  const [response, finish] = useState<{
    guild: GuildData
    retry: number
    data?: GuildData | null
    failed?: true
  }>()
  useEffect(() => {
    if (!guild.detailsDeferred) return
    const controller = new AbortController()
    const { signal } = controller
    readHighlights(dbClient(), guild, signal)
      .then((data) => {
        if (!signal.aborted) finish({ guild, retry, data })
      })
      .catch(() => {
        if (!signal.aborted) finish({ guild, retry, failed: true })
      })
    return () => controller.abort()
  }, [guild, retry])
  const current =
    response?.guild === guild && response.retry === retry ? response : null
  if (guild.detailsDeferred && !current)
    return (
      <div className="py-3 text-sm text-secondary-wh40k" role="status">
        Loading shared hits…
      </div>
    )
  if (current?.failed)
    return (
      <div
        role="alert"
        className="flex flex-wrap items-center justify-between gap-2 text-sm"
      >
        Could not load shared hits.
        <Button
          variant="outline"
          className="min-h-11"
          onClick={() => again((n) => n + 1)}
        >
          Retry hits
        </Button>
      </div>
    )
  const data = guild.detailsDeferred ? current?.data : guild
  if (!data)
    return (
      <div
        role="status"
        className="flex flex-wrap items-center justify-between gap-2 text-sm"
      >
        This snapshot changed or is no longer shared.
        {onRefresh && (
          <Button variant="outline" className="min-h-11" onClick={onRefresh}>
            Reload directory
          </Button>
        )}
      </div>
    )
  const champions =
    data.votlw_champions?.filter(isVotlwChampion).slice(0, 5) ?? []
  return (
    <>
      <DetailedBossHits
        bossHits={data.top_boss_hits}
        availableRarities={data.available_rarities}
        selectedRarities={selectedRarities}
        defaultRarities={defaultRarities}
        custom={customRarity}
        reset={onRarityReset}
      />
      {!!champions.length && (
        <div>
          <h4 className="mb-1.5 flex items-center gap-2 text-sm font-semibold text-primary-wh40k">
            <Crown aria-hidden="true" className="size-4" />
            Recent VOTLW champions
          </h4>
          <ul className="flex min-w-0 flex-wrap gap-2">
            {champions.map((winner) => (
              <li
                key={winner.season + '-' + winner.player}
                className="min-w-0 rounded-md border border-(--card-border) bg-(--card-bg) px-2 py-1 text-sm wrap-anywhere text-primary-wh40k"
              >
                <span className="text-secondary-wh40k">
                  {winner.season ? 'Season ' + winner.season : 'Season unknown'}{' '}
                  ·{' '}
                </span>
                {isGuildUuid(winner.player) ? 'Unknown player' : winner.player}
              </li>
            ))}
          </ul>
        </div>
      )}
    </>
  )
}

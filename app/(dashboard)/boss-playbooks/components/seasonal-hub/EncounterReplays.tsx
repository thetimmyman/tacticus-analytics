'use client'

import { formatNumber } from '../../utils/playbook-helpers'

import Link from 'next/link'
import { ArrowUpRight, Film, Pin, Play, Star } from 'lucide-react'
import type {
  SeasonalEncounterData,
  SeasonalHubReplay
} from '../../seasonal-hub-utils'
import { MiniTeam } from './encounter-blocks'
import { formatDamage } from './message-state'

export function encounterCatalogHref(encounter: SeasonalEncounterData) {
  const params = new URLSearchParams({ boss: encounter.bossType })
  if (encounter.boardId) params.set('board', encounter.boardId)
  return `/replays?${params.toString()}`
}

function ReplayRow({
  replay,
  separateWindow
}: {
  replay: SeasonalHubReplay
  separateWindow: boolean
}) {
  const Mark = replay.isPinnedByGuild ? Pin : replay.isFeatured ? Star : Film
  const note = replay.isPinnedByGuild
    ? 'Pinned by your guild'
    : replay.isFeatured
      ? 'Featured replay'
      : ''
  const body = (
    <>
      <span className="flex min-w-0 flex-1 items-start gap-2">
        <span title={note} className="mt-0.5 shrink-0 text-primary-wh40k">
          <Mark aria-hidden className="size-4" />
          {note && <span className="sr-only">{note} </span>}
        </span>
        <span className="min-w-0 text-sm font-medium leading-snug wrap-anywhere text-primary-wh40k">
          {replay.title}
        </span>
      </span>
      <div className="flex min-w-0 flex-wrap items-center justify-between gap-2 pl-6 @lg/guide:justify-end @lg/guide:pl-0">
        {replay.units.length > 0 && <MiniTeam units={replay.units} compact />}
        <span className="inline-flex items-center gap-1.5 text-sm font-bold tabular-nums text-primary-wh40k">
          {replay.damage !== null && (
            <span title={formatNumber(replay.damage)}>
              {formatDamage(replay.damage)}
              <span className="sr-only"> damage</span>
            </span>
          )}
          {replay.mediaHref ? (
            <>
              <Play aria-hidden className="size-4" />
              <span className="sr-only">Replay opens in a new tab</span>
            </>
          ) : (
            <ArrowUpRight aria-hidden className="size-4" />
          )}
        </span>
      </div>
    </>
  )
  const className =
    'flex min-h-11 min-w-0 flex-col justify-between gap-2 rounded-lg border border-(--card-border) bg-(--bg-secondary) px-2.5 py-2 hover:border-accent-wh40k hover:bg-(--hover-bg) @lg/guide:flex-row @lg/guide:items-center'
  return (
    <li>
      {replay.mediaHref ? (
        <a
          href={replay.mediaHref}
          target="_blank"
          rel="noopener noreferrer"
          className={className}
        >
          {body}
        </a>
      ) : (
        <Link
          href={replay.href}
          target={separateWindow ? '_blank' : undefined}
          rel={separateWindow ? 'noopener noreferrer' : undefined}
          className={className}
        >
          {body}
        </Link>
      )}
    </li>
  )
}

export function EncounterReplays({
  encounter,
  separateWindow
}: {
  encounter: SeasonalEncounterData
  separateWindow: boolean
}) {
  const { topReplays, availableReplayCount } = encounter
  return (
    <section>
      <div className="flex min-w-0 flex-wrap items-center justify-between gap-x-2">
        <h3 className="text-sm font-semibold text-primary-wh40k">Replays</h3>
        {availableReplayCount > 0 && (
          <Link
            href={encounterCatalogHref(encounter)}
            target={separateWindow ? '_blank' : undefined}
            rel={separateWindow ? 'noopener noreferrer' : undefined}
            className="inline-flex min-h-11 items-center gap-1 rounded-lg px-1 text-sm font-semibold text-primary-wh40k hover:bg-(--hover-bg) hover:underline"
          >
            {availableReplayCount === 1
              ? 'View 1 replay'
              : `All ${availableReplayCount} replays`}
            <ArrowUpRight aria-hidden className="size-4" />
          </Link>
        )}
      </div>
      {topReplays.length > 0 ? (
        <ul className="space-y-1.5">
          {topReplays.map((replay) => (
            <ReplayRow
              key={replay.id}
              replay={replay}
              separateWindow={separateWindow}
            />
          ))}
        </ul>
      ) : (
        <p className="mt-1 text-sm text-secondary-wh40k">
          {availableReplayCount > 0
            ? 'Open the catalog to see available replays.'
            : 'No replays for this encounter yet.'}
        </p>
      )}
    </section>
  )
}

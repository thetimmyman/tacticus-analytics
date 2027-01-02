'use client'

import { useId, useState } from 'react'
import Link from 'next/link'
import { ChevronDown } from 'lucide-react'
import { formatNumber } from '@tacticus/app-core/formatters'
import { BossPortrait } from '@/app/components/ui/BossPortrait'
import { getBossDisplayName } from '@/app/lib/resolvers/boss-identity'
import type { BossData, BossRecommendation } from '../types'
import type { HeroMapping } from '../utils/hero-mapping'
import {
  fightLinks,
  fightVerdict,
  mapLabel,
  seasonsLabel
} from '../utils/fight-verdict'
import { FightSwaps } from './FightSwaps'
import { PlayersChip, TeamCard } from './TeamCard'
import { AtlasLineup } from './AtlasLineup'

/** Equally good lineups listed before the rest is asked for. */
const EVEN_SHOWN = 5
const linkClass =
  'inline-flex min-h-11 items-center text-sm font-medium text-(--accent) underline-offset-4 hover:underline'

export function EncounterColumn({
  bossData,
  encounterLabel,
  heroMappings
}: {
  bossData: BossData | null
  encounterLabel: string
  heroMappings: Map<string, HeroMapping>
}) {
  const [expanded, setExpanded] = useState(false)
  const id = useId()
  const recs = bossData?.recommendations ?? []
  const name = bossData ? getBossDisplayName(bossData.boss_name) : ''
  const fight = bossData?.fight
  const verdict = bossData && recs.length ? fightVerdict(bossData) : null
  const links = bossData && fightLinks(bossData)
  const top = recs[0]
  // Both are relative to the best lineup, which a filter can hide.
  const bestShown = top?.evidence.standing === 'best'
  const different = bestShown
    ? recs.find((rec) => rec.team_hash === fight?.alternative)
    : undefined
  const even = recs
    .filter((rec) => rec !== top && rec.evidence.standing === 'even')
    .slice(0, EVEN_SHOWN)
  // The way out for players without the top heroes, unless listed already.
  const other = different && !even.includes(different) ? different : null
  const rest = recs.filter(
    (rec) => rec !== top && rec !== other && !even.includes(rec)
  )
  const card = (rec: BossRecommendation) => (
    <TeamCard key={rec.team_hash} rec={rec} heroMappings={heroMappings} />
  )
  return (
    <section className="min-w-0 space-y-2" aria-labelledby={id}>
      <h3
        id={id}
        className="flex min-h-9 min-w-0 items-center gap-1.5 text-sm font-semibold wrap-anywhere text-primary-wh40k"
      >
        {bossData && (
          <BossPortrait
            bossName={bossData.boss_name}
            lookupName={bossData.boss_lookup_name}
            size="small"
            variant="icon"
            className="shrink-0"
          />
        )}
        <span>
          <span className="font-medium text-secondary-wh40k">
            {encounterLabel}
          </span>
          {name && ` · ${name}`}
        </span>
      </h3>
      {!verdict ? (
        <div className="rounded-lg border border-dashed border-(--card-border) p-3 text-sm text-secondary-wh40k">
          No matching lineups
        </div>
      ) : (
        <>
          <div>
            <p className="text-sm leading-snug text-primary-wh40k">
              <strong>{verdict.headline}.</strong> {verdict.detail}
            </p>
            <div className="flex min-w-0 flex-wrap items-center justify-between gap-x-3">
              <p className="py-1 text-xs text-secondary-wh40k">
                {[mapLabel(fight?.map), seasonsLabel(fight?.seasons)]
                  .filter(Boolean)
                  .join(' · ')}
              </p>
              {links?.replays && (
                <Link className={linkClass} href={links.replays}>
                  Find replays
                  <span className="sr-only"> of {name}</span>
                </Link>
              )}
            </div>
          </div>
          {top && card(top)}
          {even.length > 0 && (
            <section>
              <h4 className="text-sm font-semibold text-primary-wh40k">
                May be just as good
              </h4>
              <ul className="divide-y divide-(--card-border)">
                {even.map((rec) => (
                  <li
                    key={rec.team_hash}
                    className="flex min-w-0 items-start justify-between gap-2 py-2"
                  >
                    <AtlasLineup
                      small
                      label={`Lineup: ${rec.team_composition}`}
                      rec={rec}
                      heroMappings={heroMappings}
                    />
                    <span className="shrink-0 text-right text-sm font-semibold tabular-nums text-primary-wh40k">
                      {formatNumber(Math.round(rec.evidence.typical ?? 0))}
                      <span className="block font-normal">
                        <PlayersChip rec={rec} />
                      </span>
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          )}
          <FightSwaps
            lineup={top?.team_composition ?? ''}
            swaps={bestShown ? (fight?.swaps ?? []) : []}
            heroMappings={heroMappings}
          />
          {other && (
            <section className="space-y-1">
              <h4 className="text-sm font-semibold text-primary-wh40k">
                Without these heroes
              </h4>
              {card(other)}
            </section>
          )}
          {rest.length > 0 && (
            <>
              <button
                type="button"
                className="flex min-h-11 w-full items-center justify-center gap-1.5 rounded-lg border border-(--card-border) text-sm font-medium text-(--accent) hover:bg-(--hover-bg)"
                onClick={() => setExpanded((value) => !value)}
                aria-expanded={expanded}
                aria-controls={id + '-extra'}
              >
                {expanded
                  ? 'Show fewer lineups'
                  : `Show ${rest.length} more lineup${rest.length === 1 ? '' : 's'}`}
                <span className="sr-only">
                  {' '}
                  for {encounterLabel} {name}
                </span>
                <ChevronDown
                  aria-hidden="true"
                  className={expanded ? 'size-4 rotate-180' : 'size-4'}
                />
              </button>
              <div id={id + '-extra'} className="space-y-2" hidden={!expanded}>
                {expanded && rest.map(card)}
              </div>
            </>
          )}
          {links && (
            <div className="flex flex-wrap gap-x-4">
              <Link className={linkClass} href={links.playbook}>
                Open playbook
                <span className="sr-only"> for {name}</span>
              </Link>
            </div>
          )}
        </>
      )}
    </section>
  )
}

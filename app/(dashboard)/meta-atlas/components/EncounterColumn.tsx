'use client'

import { useId, useState } from 'react'
import Link from 'next/link'
import { ChevronDown } from 'lucide-react'
import { BossPortrait } from '@/app/components/ui/BossPortrait'
import { getBossDisplayName } from '@/app/lib/resolvers/boss-identity'
import type { BossData, BossRecommendation } from '../types'
import type { HeroMapping } from '../utils/hero-mapping'
import {
  damageAxis,
  fightLinks,
  fightVerdict,
  mapLabel,
  seasonsLabel
} from '../utils/fight-verdict'
import { FightSwaps } from './FightSwaps'
import { TeamCard } from './TeamCard'

/** Lineups shown before the rest is asked for. */
const SHOWN = 3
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
  const axis = damageAxis(recs)
  const different = recs.find((rec) => rec.team_hash === fight?.alternative)
  const first = recs.slice(0, SHOWN)
  // A different team is the way out for players without the top heroes.
  if (different && !first.includes(different)) first[SHOWN - 1] = different
  const rest = recs.filter((rec) => !first.includes(rec))
  const card = (rec: BossRecommendation) => (
    <TeamCard
      key={rec.team_hash}
      rec={rec}
      axis={axis}
      heroMappings={heroMappings}
      note={
        rec === different
          ? rec.evidence.standing === 'even'
            ? 'Different team, may be just as good'
            : `Different team, ${Math.round((1 - (rec.evidence.share ?? 1)) * 100)}% behind`
          : undefined
      }
    />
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
            <p className="mt-0.5 text-xs text-secondary-wh40k">
              {[mapLabel(fight?.map), seasonsLabel(fight?.seasons)]
                .filter(Boolean)
                .join(' · ')}
            </p>
          </div>
          <div className="space-y-2">{first.map(card)}</div>
          <FightSwaps swaps={fight?.swaps ?? []} heroMappings={heroMappings} />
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
              {links.replays && (
                <Link className={linkClass} href={links.replays}>
                  Find replays
                  <span className="sr-only"> of {name}</span>
                </Link>
              )}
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

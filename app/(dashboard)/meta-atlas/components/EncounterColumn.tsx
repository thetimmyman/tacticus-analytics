'use client'

import { useId, useState } from 'react'
import { ChevronDown } from 'lucide-react'
import { BossPortrait } from '@/app/components/ui/BossPortrait'
import { getBossDisplayName } from '@/app/lib/resolvers/boss-identity'
import type { BossData } from '../types'
import { TeamCard } from './TeamCard'
import type { HeroMapping } from '../utils/hero-mapping'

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
  const extra = recs.length - 3
  const name = bossData ? getBossDisplayName(bossData.boss_name) : ''
  const first = recs[0]?.damage_p90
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
      {recs.length === 0 ? (
        <div className="rounded-lg border border-dashed border-(--card-border) p-3 text-sm text-secondary-wh40k">
          No matching lineups
        </div>
      ) : (
        <>
          <div className="space-y-2">
            {recs.slice(0, 3).map((rec, index) => (
              <TeamCard
                key={rec.team_hash}
                rec={rec}
                rank={index + 1}
                leadingDamage={first}
                heroMappings={heroMappings}
              />
            ))}
          </div>
          {extra > 0 && (
            <>
              <button
                type="button"
                className="flex min-h-11 w-full items-center justify-center gap-1.5 rounded-lg border border-(--card-border) text-sm font-medium text-(--accent) hover:bg-(--hover-bg)"
                onClick={() => setExpanded((value) => !value)}
                aria-expanded={expanded}
                aria-controls={id + '-extra'}
              >
                {expanded
                  ? 'Show top 3'
                  : `Show ${extra} more lineup${extra === 1 ? '' : 's'}`}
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
                {expanded &&
                  recs
                    .slice(3)
                    .map((rec, index) => (
                      <TeamCard
                        key={rec.team_hash}
                        rec={rec}
                        rank={index + 4}
                        leadingDamage={first}
                        heroMappings={heroMappings}
                      />
                    ))}
              </div>
            </>
          )}
        </>
      )}
    </section>
  )
}

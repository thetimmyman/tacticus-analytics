'use client'

import { ArrowRight } from 'lucide-react'
import { lineupUnits } from '@/app/lib/meta/lineup-evidence'
import type { FightSummary } from '../types'
import { resolveHeroMapping, type HeroMapping } from '../utils/hero-mapping'
import { HeroTile } from './AtlasLineup'

/** For each unit of the top lineup: the best recorded stand-in, if any. */
export function FightSwaps({
  lineup,
  swaps,
  heroMappings
}: {
  /** The top lineup's composition. */
  lineup: string
  swaps: FightSummary['swaps']
  heroMappings: Map<string, HeroMapping>
}) {
  if (!swaps.length) return null
  const { heroes, mow } = lineupUnits(lineup)
  const units = mow ? [...heroes, mow] : heroes
  const name = (unit: string) =>
    resolveHeroMapping(unit, heroMappings)?.display_name || unit
  return (
    <section className="rounded-lg bg-(--hover-bg) p-2">
      <h4 className="text-sm font-semibold text-primary-wh40k">
        Missing one from the top lineup?
      </h4>
      <ul className="mt-1 divide-y divide-(--card-border)">
        {units.map((unit) => {
          // Swaps arrive best first.
          const swap = swaps.find((entry) => entry.out === unit)
          return (
            <li
              key={unit}
              className="flex min-h-11 min-w-0 items-center gap-1.5 py-1.5 text-xs text-primary-wh40k"
            >
              <HeroTile name={unit} heroMappings={heroMappings} small />
              {swap ? (
                <>
                  <ArrowRight
                    aria-hidden="true"
                    className="size-3.5 shrink-0"
                  />
                  <HeroTile name={swap.in} heroMappings={heroMappings} small />
                  <span className="min-w-0 flex-1 leading-snug wrap-anywhere">
                    No {name(unit)}? Use {name(swap.in)}
                  </span>
                  <span
                    className={`shrink-0 text-right tabular-nums ${swap.clear ? 'font-semibold' : 'text-secondary-wh40k'}`}
                  >
                    {swap.clear
                      ? `${Math.round(-swap.change * 100)}% less damage`
                      : 'About the same'}
                  </span>
                </>
              ) : (
                <span className="min-w-0 flex-1 leading-snug wrap-anywhere text-secondary-wh40k">
                  {name(unit)}: no tested replacement
                </span>
              )}
            </li>
          )
        })}
      </ul>
    </section>
  )
}

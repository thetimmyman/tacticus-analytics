'use client'

import { ArrowRight } from 'lucide-react'
import type { FightSummary } from '../types'
import { resolveHeroMapping, type HeroMapping } from '../utils/hero-mapping'
import { HeroTile } from './AtlasLineup'

const SHOWN = 4

/** One-hero changes to the top lineup, for players who lack one of its units. */
export function FightSwaps({
  swaps,
  heroMappings
}: {
  swaps: FightSummary['swaps']
  heroMappings: Map<string, HeroMapping>
}) {
  if (!swaps.length) return null
  const name = (unit: string) =>
    resolveHeroMapping(unit, heroMappings)?.display_name || unit
  return (
    <section className="rounded-lg bg-(--hover-bg) p-2">
      <h4 className="text-sm font-semibold text-primary-wh40k">
        Missing one? Swap it in the top lineup
      </h4>
      <ul className="mt-1 divide-y divide-(--card-border)">
        {swaps.slice(0, SHOWN).map((swap) => (
          <li
            key={swap.team_hash}
            className="flex min-w-0 items-center gap-1.5 py-1.5 text-xs text-primary-wh40k"
          >
            <HeroTile name={swap.out} heroMappings={heroMappings} small />
            <ArrowRight aria-hidden="true" className="size-3.5 shrink-0" />
            <HeroTile name={swap.in} heroMappings={heroMappings} small />
            <span className="min-w-0 flex-1 leading-snug wrap-anywhere">
              {name(swap.in)}
              <span className="text-secondary-wh40k">
                {' '}
                for {name(swap.out)}
              </span>
            </span>
            <span
              className={`shrink-0 text-right tabular-nums ${swap.clear ? 'font-semibold' : 'text-secondary-wh40k'}`}
            >
              {swap.clear
                ? `${Math.round(swap.change * 100)}% damage`.replace('-', '−')
                : 'No clear loss'}
            </span>
          </li>
        ))}
      </ul>
    </section>
  )
}

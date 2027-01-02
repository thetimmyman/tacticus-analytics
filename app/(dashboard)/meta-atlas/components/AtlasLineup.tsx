'use client'

import { useMemo } from 'react'
import { resolveHeroMapping, type HeroMapping } from '../utils/hero-mapping'
import type { BossRecommendation } from '../types'

type HeroMappings = Map<string, HeroMapping>

/** 36px is the smallest identifiable size that fits six slots in 320px; steps up at `sm`/`xl`. */
const HERO_TILE = 'h-9 w-9 sm:h-10 sm:w-10 xl:h-12 xl:w-12'

export function HeroTile({
  name,
  heroMappings,
  small = false
}: {
  name: string
  heroMappings: HeroMappings
  small?: boolean
}) {
  const size = small ? 'size-8' : HERO_TILE
  const mapping = resolveHeroMapping(name, heroMappings)
  const displayName = mapping?.display_name || name

  return mapping?.web_icon_url ? (
    <img
      src={mapping.web_icon_url}
      alt={displayName}
      title={displayName}
      className={`${size} shrink-0 rounded-md border border-(--card-border) bg-(--bg-secondary) object-cover`}
      loading="lazy"
    />
  ) : (
    <div
      className={`${size} shrink-0 rounded-md border border-(--card-border) bg-(--hover-bg) flex items-center justify-center text-xs font-bold text-secondary-wh40k`}
      title={name}
    >
      {name.slice(0, 2).toUpperCase()}
    </div>
  )
}

export function AtlasLineup({
  rec,
  heroMappings,
  label = 'Top team composition',
  small = false
}: {
  label?: string
  small?: boolean
  rec: Pick<BossRecommendation, 'team_composition'>
  heroMappings: HeroMappings
}) {
  const { heroes, mow } = useMemo(() => {
    const parts = rec.team_composition.split(/\s*\+\s*/u)
    const heroesPart = parts[0] || ''
    const mowPart = parts[1]?.trim() || null
    return {
      heroes: heroesPart
        .split(',')
        .map((h) => h.trim())
        .filter(Boolean),
      mow: mowPart
    }
  }, [rec.team_composition])

  return (
    <div
      role="group"
      aria-label={label}
      className="flex min-w-0 flex-wrap items-center gap-0.5"
    >
      <div className="flex min-w-0 flex-wrap items-center gap-0.5">
        {heroes.map((hero) => (
          <HeroTile
            key={hero}
            name={hero}
            heroMappings={heroMappings}
            small={small}
          />
        ))}
        {/* Separator and MoW tile wrap together so a bare "+" is never stranded. */}
        {mow && (
          <span className="flex shrink-0 items-center gap-0.5">
            <span
              aria-hidden="true"
              className="mx-0.5 text-sm text-secondary-wh40k"
            >
              +
            </span>
            <HeroTile name={mow} heroMappings={heroMappings} small={small} />
          </span>
        )}
      </div>
      <p className="min-w-0 basis-full pt-0.5 text-xs leading-snug wrap-anywhere text-secondary-wh40k">
        {heroes
          .map(
            (hero) =>
              resolveHeroMapping(hero, heroMappings)?.display_name || hero
          )
          .join(' · ')}
        {mow &&
          ` + ${resolveHeroMapping(mow, heroMappings)?.display_name || mow}`}
        {!heroes.length && !mow && 'Lineup unavailable'}
      </p>
    </div>
  )
}

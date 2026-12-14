'use client'

import { formatNumber } from '@tacticus/app-core/formatters'
import { resolveHeroMapping, type HeroMapping } from '../utils/hero-mapping'

type HeroInfo = {
  name: string
  icon_url?: string | null
}

type TeamComparisonViewProps = {
  yourTeam: {
    heroes: HeroInfo[]
    damage: number | null
    label?: string
  } | null
  globalTeam: {
    heroes: HeroInfo[]
    damage: number | null
    label?: string
  } | null
  heroMappings: Map<string, HeroMapping>
}

function parseTeamComposition(
  composition: string | null | undefined,
  heroMappings: Map<string, HeroMapping>
): HeroInfo[] {
  if (!composition) return []

  const parts = composition.split(' + ')
  const heroesPart = parts[0] || ''
  const mowPart = parts[1]?.trim() || null

  const heroNames = heroesPart
    .split(',')
    .map((h) => h.trim())
    .filter(Boolean)

  if (mowPart) {
    heroNames.push(mowPart)
  }

  return heroNames.map((name) => {
    const mapping = resolveHeroMapping(name, heroMappings)
    return {
      name: mapping?.display_name || name,
      icon_url: mapping?.web_icon_url || null
    }
  })
}

export function TeamComparisonView({
  yourTeam,
  globalTeam,
  heroMappings: _heroMappings
}: TeamComparisonViewProps) {
  void _heroMappings
  return (
    <div className="grid min-w-0 gap-2 sm:grid-cols-2">
      {[
        { key: 'own', team: yourTeam, name: 'Your team' },
        { key: 'target', team: globalTeam, name: 'Target' }
      ].map(({ key, team, name }) => (
        <section
          key={key}
          className="min-w-0 rounded-lg border border-(--card-border) p-3"
        >
          <h3 className="flex flex-wrap items-center justify-between gap-1 text-sm font-semibold">
            {team?.label || name}
            {team?.damage != null && (
              <span className="text-(--accent) tabular-nums">
                {formatNumber(team.damage)} P90
              </span>
            )}
          </h3>
          {!team?.heroes.length ? (
            <p className="mt-1 text-sm text-secondary-wh40k">
              No matching lineup.
            </p>
          ) : (
            <>
              <div className="mt-2 flex flex-wrap items-center gap-1">
                {team.heroes.map((hero) =>
                  hero.icon_url ? (
                    <img
                      key={hero.name}
                      src={hero.icon_url}
                      alt=""
                      title={hero.name}
                      className="size-9 rounded-md border border-(--card-border) object-cover"
                    />
                  ) : (
                    <span
                      aria-hidden
                      key={hero.name}
                      className="grid size-9 place-items-center rounded-md bg-(--hover-bg) text-xs font-semibold"
                    >
                      {hero.name.slice(0, 2)}
                    </span>
                  )
                )}
              </div>
              <p className="mt-1 text-xs wrap-anywhere text-secondary-wh40k">
                {team.heroes.map((hero) => hero.name).join(' · ')}
              </p>
            </>
          )}
        </section>
      ))}
    </div>
  )
}

export { parseTeamComposition }

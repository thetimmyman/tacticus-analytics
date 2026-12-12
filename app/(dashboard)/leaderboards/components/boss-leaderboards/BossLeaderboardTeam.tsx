import {
  parseHeroDetails,
  parseMachineOfWarDetails,
  type HeroMapping
} from '@/app/lib/utils/battle-log-helpers'
import type { BossLeaderboardEntry } from './model'

interface BossLeaderboardTeamProps {
  entry: Pick<BossLeaderboardEntry, 'heroDetails' | 'machineOfWarDetails'>
  heroMappings: Map<string, HeroMapping>
  variant: 'mobile' | 'desktop'
}

export function BossLeaderboardTeam({
  entry,
  heroMappings,
  variant
}: BossLeaderboardTeamProps) {
  const heroes = parseHeroDetails(entry.heroDetails)
  const mow = parseMachineOfWarDetails(entry.machineOfWarDetails)
  const mowMapping = mow ? heroMappings.get(mow) : undefined

  if (!heroes.length && !mow)
    return (
      <span className="text-xs text-secondary-wh40k wrap-anywhere">
        Team unavailable
      </span>
    )

  const size = variant === 'mobile' ? 40 : 34
  const heroKeyPrefix = variant === 'mobile' ? 'hero' : 'table-hero'

  const team = (
    <div className="flex flex-wrap items-center gap-1">
      {heroes.map((heroId) => {
        const mapping = heroMappings.get(heroId)
        const heroKey = `${heroKeyPrefix}-${heroId}`
        return mapping?.web_icon_url ? (
          <img
            key={heroKey}
            src={mapping.web_icon_url}
            alt={mapping.display_name || heroId}
            title={mapping.display_name || heroId}
            width={size}
            height={size}
            loading="lazy"
            className="aspect-square rounded-md object-cover"
          />
        ) : (
          <span
            key={heroKey}
            className="text-xs text-secondary-wh40k wrap-anywhere"
            title={heroId}
          >
            {heroId}
          </span>
        )
      })}
      {mow && (
        <>
          <span className="mx-1 text-secondary-wh40k">|</span>
          {mowMapping?.web_icon_url ? (
            <img
              src={mowMapping.web_icon_url}
              alt={mowMapping.display_name || mow}
              title={mowMapping.display_name || mow}
              width={size}
              height={size}
              loading="lazy"
              className="aspect-square rounded-md object-cover border border-primary-wh40k"
            />
          ) : variant === 'mobile' ? (
            <span
              className="text-xs text-secondary-wh40k wrap-anywhere"
              title={mow}
            >
              {mow}
            </span>
          ) : (
            <span className="text-xs text-secondary-wh40k wrap-anywhere">
              MoW
            </span>
          )}
        </>
      )}
    </div>
  )

  if (variant === 'desktop') return team

  return (
    <div className="min-w-0">
      <span className="sr-only">Team composition</span>
      {team}
    </div>
  )
}

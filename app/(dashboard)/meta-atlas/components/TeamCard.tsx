'use client'

import { formatNumber } from '@tacticus/app-core/formatters'
import { getMetaTeamColorClasses } from '@/app/lib/meta/meta-team-styling'
import type { BossRecommendation } from '../types'
import type { HeroMapping } from '../utils/hero-mapping'
import { ConfidenceChip } from './ConfidenceChip'
import { AtlasLineup } from './AtlasLineup'

export function TeamCard({
  rec,
  rank,
  heroMappings,
  leadingDamage
}: {
  rec: BossRecommendation
  rank: number
  heroMappings: Map<string, HeroMapping>
  leadingDamage?: number
}) {
  const category = rec.meta_team || 'Custom'
  const pct =
    leadingDamage && leadingDamage > 0
      ? Math.max(0, Math.min(100, (100 * rec.damage_p90) / leadingDamage))
      : null
  const stats = [
    ['P90', rec.damage_p90],
    ['Avg', rec.damage_avg],
    ['P75', rec.damage_p75],
    ['Max', rec.damage_max]
  ] as const
  return (
    <div className="min-w-0 space-y-2 rounded-lg border border-(--card-border) bg-(--card-bg) p-2 text-sm text-primary-wh40k">
      <div className="flex min-w-0 flex-wrap items-center gap-1.5">
        <span className="font-semibold tabular-nums">#{rank}</span>
        <span
          className={`rounded-md border px-1.5 py-0.5 text-xs font-medium wrap-anywhere ${getMetaTeamColorClasses(category, false)}`}
        >
          {category}
        </span>
        <ConfidenceChip attackCount={rec.attack_count} className="ml-auto" />
      </div>
      <AtlasLineup
        label={`Lineup ${rank}`}
        rec={rec}
        heroMappings={heroMappings}
      />
      <dl className="flex flex-wrap justify-between gap-x-2 gap-y-1">
        {stats.map(([label, damage]) => (
          <div key={label}>
            <dt className="text-xs text-secondary-wh40k">{label}</dt>
            <dd
              className={`tabular-nums ${label === 'P90' ? 'font-bold text-(--accent)' : 'font-medium'}`}
            >
              {formatNumber(Math.round(damage))}
            </dd>
          </div>
        ))}
      </dl>
      {pct !== null && (
        <div className="grid grid-cols-[minmax(0,1fr)_7rem] items-center gap-2 text-right text-xs text-secondary-wh40k tabular-nums">
          <div
            className="h-1.5 min-w-8 flex-1 overflow-hidden rounded-full bg-(--hover-bg)"
            aria-hidden="true"
          >
            <div
              className="h-full rounded-full bg-(--accent)"
              style={{ width: `${pct}%` }}
            />
          </div>
          <span>
            {pct === 100
              ? rank === 1
                ? 'Top P90'
                : 'Joint top P90'
              : `${Math.round(pct * 10) / 10}% of top P90`}
          </span>
        </div>
      )}
    </div>
  )
}

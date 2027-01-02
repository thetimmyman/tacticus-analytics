'use client'

import { ChevronDown } from 'lucide-react'
import { formatNumber } from '@tacticus/app-core/formatters'
import { getMetaTeamColorClasses } from '@/app/lib/meta/meta-team-styling'
import type { BossRecommendation } from '../types'
import type { HeroMapping } from '../utils/hero-mapping'
import { SMALL_SAMPLE_PLAYERS, seasonsLabel } from '../utils/fight-verdict'
import { AtlasLineup } from './AtlasLineup'

const damage = (value: number | null) =>
  value == null ? '—' : formatNumber(Math.round(value))

const STANDING = {
  best: 'Top lineup',
  even: 'May be just as good',
  behind: 'Behind',
  few: 'Not ranked'
} as const

/** How many players stand behind a figure, with a warning when it is few. */
export function PlayersChip({ rec }: { rec: BossRecommendation }) {
  const { players } = rec.evidence
  const small = !players || players < SMALL_SAMPLE_PLAYERS
  return (
    <span className="inline-flex items-center gap-1 whitespace-nowrap text-xs tabular-nums text-secondary-wh40k">
      {small && (
        <span
          aria-hidden="true"
          className="size-1.5 rounded-full bg-orange-400"
        />
      )}
      {players
        ? `${small ? 'Only ' : ''}${formatNumber(players, 0)} players`
        : 'Under 10 players'}
    </span>
  )
}

export function TeamCard({
  rec,
  heroMappings,
  axis,
  note
}: {
  rec: BossRecommendation
  heroMappings: Map<string, HeroMapping>
  /** Places a damage value on the fight's shared scale, 0 to 100. */
  axis?: ((damage: number) => number) | null
  note?: string
}) {
  const { evidence } = rec
  const { standing, typical, low, high, share, recorded } = evidence
  const best = standing === 'best'
  const behind =
    standing === 'behind' && share
      ? `${Math.round((1 - share) * 100)}% behind`
      : STANDING[standing]
  const category = rec.meta_team
  const numbers = [
    ['Half of hits reach', recorded.median],
    ['Average hit', recorded.mean],
    ['Weakest tenth, up to', recorded.p10],
    ['Best tenth, from', recorded.p90]
  ] as const
  return (
    <article
      className={`min-w-0 rounded-lg border bg-(--card-bg) p-2 text-sm text-primary-wh40k ${best ? 'border-[color-mix(in_srgb,var(--accent)_55%,var(--card-border))]' : 'border-(--card-border)'}`}
      aria-label={`${note ?? behind}: ${rec.team_composition}`}
    >
      <div className="flex min-w-0 items-start justify-between gap-2">
        <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
          <span
            className={
              best
                ? 'font-semibold text-(--accent)'
                : 'font-medium text-primary-wh40k'
            }
          >
            {note ?? behind}
          </span>
          {category && (
            <span
              className={`rounded-md border px-1.5 py-0.5 text-xs font-medium wrap-anywhere ${getMetaTeamColorClasses(category, false)}`}
            >
              {category}
            </span>
          )}
        </div>
        <strong className="shrink-0 text-base leading-tight tabular-nums">
          {damage(typical ?? recorded.median)}
          <span className="ml-1 text-xs font-normal text-secondary-wh40k">
            {typical ? 'typical' : 'median'}
            <span className="sr-only"> damage</span>
          </span>
        </strong>
      </div>
      <div className="mt-2">
        <AtlasLineup
          label={`Lineup: ${rec.team_composition}`}
          rec={rec}
          heroMappings={heroMappings}
        />
      </div>
      {typical && low && high && axis && (
        <div
          aria-hidden="true"
          className="relative mt-2 h-3 rounded-full bg-(--hover-bg)"
        >
          <span
            className={`absolute inset-y-0.5 rounded-full ${best ? 'bg-(--accent) opacity-45' : 'bg-(--accent) opacity-25'}`}
            style={{
              left: `${axis(low)}%`,
              width: `${axis(high) - axis(low)}%`
            }}
          />
          <span
            className="absolute inset-y-0 w-1 -translate-x-1/2 rounded-full bg-(--accent)"
            style={{ left: `${axis(typical)}%` }}
          />
        </div>
      )}
      <details className="group -mb-2">
        <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 text-xs text-secondary-wh40k [&::-webkit-details-marker]:hidden">
          {typical ? (
            <span className="tabular-nums">
              Likely {damage(low)}–{damage(high)}
            </span>
          ) : (
            <span>Recorded median only</span>
          )}
          <span className="ml-auto">
            <PlayersChip rec={rec} />
          </span>
          <ChevronDown
            aria-hidden="true"
            className="size-4 shrink-0 group-open:rotate-180"
          />
          <span className="sr-only">Show recorded hits</span>
        </summary>
        <dl className="grid grid-cols-[1fr_auto] gap-x-3 gap-y-1 border-t border-(--card-border) py-2 text-xs">
          <dt className="col-span-2 font-semibold">
            Recorded hits, season {recorded.season}
          </dt>
          {numbers.map(([label, value]) => (
            <div key={label} className="contents">
              <dt className="text-secondary-wh40k">{label}</dt>
              <dd className="text-right font-medium tabular-nums">
                {damage(value)}
              </dd>
            </div>
          ))}
        </dl>
        <p className="pb-1 text-xs leading-relaxed text-secondary-wh40k">
          {formatNumber(evidence.runs, 0)} hits
          {evidence.guilds ? ` from ${evidence.guilds} guilds` : ''} ·{' '}
          {seasonsLabel(evidence.seasons)}.
          {evidence.weak_runs > 0 &&
            ` ${formatNumber(evidence.weak_runs, 0)} under 10k, counted.`}
          {evidence.kills > 0 &&
            ` ${formatNumber(evidence.kills, 0)} killed the boss and are left out, because its last health caps the damage.`}
          {evidence.changed && ' Results differ a lot between seasons.'}
        </p>
      </details>
    </article>
  )
}

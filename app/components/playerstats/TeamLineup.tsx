import { useState } from 'react'
import { Check, ArrowLeft } from 'lucide-react'
import { TIER_LABELS } from '@/app/(dashboard)/guild-teams/guild-teams-shared'
import { TeamPortrait } from '@/app/(dashboard)/guild-teams/components/TeamPortrait'
import { getStarsFromProgressionIndex } from '@/app/lib/tacticus/stars'
import { StarDisplay } from '@/app/components/StarDisplay'
import { precise } from './report-values'
import type { PlayerTeam } from './player-teams'

const tiers = ['core', 'secondary', 'tertiary'] as const

function Character({ hero }: { hero: PlayerTeam['heroes'][number] }) {
  const { entry } = hero
  const machine = entry?.category?.toLowerCase() === 'mow'
  const stars =
    entry?.progression_index != null
      ? getStarsFromProgressionIndex(entry.progression_index)
      : entry?.stars
  return (
    <li className="flex min-w-0 items-center gap-2 border-t border-(--card-border) py-2 first:border-t-0">
      <TeamPortrait
        unitId={hero.unitId}
        icon={entry?.web_icon_url}
        name={hero.displayName}
        className={'h-14 w-11 ' + (!entry ? 'grayscale' : '')}
      />
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold leading-snug wrap-anywhere">
          {hero.displayName}
        </p>
        {entry ? (
          <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-secondary-wh40k">
            {entry.progression_index != null && (
              <div aria-hidden>
                <StarDisplay
                  progressionIndex={entry.progression_index}
                  size="sm"
                />
              </div>
            )}
            {stars != null && (
              <span
                className={
                  entry.progression_index != null ? 'sr-only' : undefined
                }
              >
                {stars} stars
              </span>
            )}
            {entry.rarity && <span>{entry.rarity}</span>}
            {machine ? (
              <span>Machine of War</span>
            ) : (
              entry.rank_name && <span>{entry.rank_name}</span>
            )}
          </div>
        ) : (
          <span className="text-xs text-secondary-wh40k">No roster data</span>
        )}
      </div>
      {entry && (
        <dl className="flex min-w-0 shrink-0 flex-col gap-y-0.5 text-xs tabular-nums">
          {(
            [
              ['Level', entry.xp_level],
              ['Active', entry.active_ability_level],
              ['Passive', entry.passive_ability_level]
            ] as const
          ).map(([name, value]) => (
            <div key={name} className="flex justify-between gap-2">
              <dt className="text-secondary-wh40k">{name}</dt>
              <dd className="font-semibold">{precise(value)}</dd>
            </div>
          ))}
        </dl>
      )}
    </li>
  )
}

export function TeamLineup({
  team,
  back
}: {
  team: PlayerTeam
  back?: () => void
}) {
  const [mode, setMode] = useState('all')
  const filters = [
    { id: 'all', label: 'All', count: team.heroes.length },
    { id: 'core', label: 'Core only', count: team.core.length },
    { id: 'missing', label: 'No data', count: team.heroes.length - team.count }
  ]
  const shown = team.heroes.filter((h) =>
    mode === 'core' ? h.tier === 'core' : mode === 'missing' ? !h.entry : true
  )
  return (
    <>
      {back && (
        <button
          type="button"
          onClick={back}
          className="mb-1 inline-flex min-h-11 items-center gap-1.5 rounded-lg px-1.5 text-sm font-medium hover:bg-(--hover-bg)"
        >
          <ArrowLeft className="size-4" aria-hidden />
          All teams
        </button>
      )}
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="text-lg font-semibold">{team.name}</h3>
        <span className="text-sm text-secondary-wh40k">
          {team.count ? (
            <>
              Score{' '}
              <strong className="tabular-nums text-primary-wh40k">
                {precise(team.score)}
              </strong>
            </>
          ) : (
            'No scores yet'
          )}
        </span>
      </div>
      <p className="mt-0.5 text-xs text-secondary-wh40k">
        Roster data for {team.count} of {team.heroes.length} characters ·{' '}
        {team.coreCount} of {team.core.length} core
      </p>
      <div
        role="group"
        aria-label="Team roster view"
        className="my-3 flex flex-wrap gap-1 rounded-xl border border-(--card-border) bg-(--surface-well) p-0.5 text-xs sm:text-sm"
      >
        {filters.map((filter) => (
          <button
            type="button"
            key={filter.id}
            aria-pressed={mode === filter.id}
            onClick={() => setMode(filter.id)}
            className="min-h-11 flex-1 rounded-lg border border-transparent px-1 font-semibold whitespace-nowrap text-secondary-wh40k hover:bg-(--hover-bg) hover:text-primary-wh40k aria-pressed:border-[color-mix(in_srgb,var(--accent)_45%,var(--card-border))] aria-pressed:bg-(--card-bg) aria-pressed:text-primary-wh40k aria-pressed:shadow-[inset_0_-2px_0_var(--accent)]"
          >
            {filter.label} <span className="tabular-nums">{filter.count}</span>
          </button>
        ))}
      </div>
      {shown.length === 0 ? (
        <p role="status" className="flex items-center gap-2 py-3 text-sm">
          <Check aria-hidden className="size-4" />
          Roster data is available for every character in this team.
        </p>
      ) : (
        tiers.map((tier) => {
          const group = shown.filter((h) => h.tier === tier)
          if (!group.length) return null
          return (
            <div key={tier} className="mb-2 last:mb-0">
              <h4 className="flex items-center justify-between gap-2 rounded-md bg-(--hover-bg) px-2 py-1.5 text-sm font-semibold">
                {TIER_LABELS[tier]}{' '}
                <span className="text-xs font-normal text-secondary-wh40k">
                  {tier === 'core'
                    ? 'Full weight'
                    : tier === 'secondary'
                      ? 'Half weight'
                      : 'One-third weight'}
                </span>
              </h4>
              <ul className="grid min-w-0 gap-x-5 @2xl:grid-cols-2 @5xl:grid-cols-3">
                {group.map((hero) => (
                  <Character key={hero.unitId} hero={hero} />
                ))}
              </ul>
            </div>
          )
        })
      )}
    </>
  )
}

'use client'

import type { TeamComposition } from '@tacticus/app-core/meta-analysis.types'
import { useHeroCatalog } from '@/app/lib/catalogs/heroes'
import { sortTeamUnitNamesForDisplay } from '@/app/lib/team-display-order'
import TeamCompositionDisplay from '@/app/components/TeamCompositionDisplay'
import { formatNumber } from '@/app/lib/utils/number-format'
import { parseMachineOfWarDetails } from '@/app/lib/utils/battle-log-helpers'
import {
  categoryLabels,
  knownStability,
  reportedCount,
  variation
} from '../_utils/analysis'

const precise = new Intl.NumberFormat('en-US', { maximumFractionDigits: 1 })
export function measured(value?: number | null) {
  return value != null && Number.isFinite(value) ? formatNumber(value) : '—'
}
export function unitLabel(team: TeamComposition) {
  const heroes = team.heroNames?.join(' · ') || team.compositionDisplay
  const machine = parseMachineOfWarDetails(team.machineOfWarDetails)
  return [heroes, machine].filter(Boolean).join(' + ') || 'Lineup unavailable'
}
export function TeamLineup({ team }: { team: TeamComposition }) {
  const { data: catalog } = useHeroCatalog()
  const ordered = sortTeamUnitNamesForDisplay(team.heroNames ?? [], { catalog })
  return (
    <div className="min-w-0 space-y-1.5 text-left font-normal whitespace-normal">
      {team.heroDetails && (
        <div aria-hidden>
          <TeamCompositionDisplay
            heroDetails={team.heroDetails}
            machineOfWarDetails={team.machineOfWarDetails}
            iconSize={32}
            className="flex-wrap [&>span]:mx-0.5 [&_img]:size-8! [&_img]:object-cover"
          />
        </div>
      )}
      <p className="text-xs leading-relaxed wrap-anywhere text-primary-wh40k">
        {unitLabel({ ...team, heroNames: ordered })}
      </p>
    </div>
  )
}
export function Category({ team }: { team: TeamComposition }) {
  return (
    <span className="text-sm font-semibold whitespace-normal wrap-anywhere">
      {categoryLabels(team).join(' · ')}
    </span>
  )
}
export function Stability({ team }: { team: TeamComposition }) {
  const cv = variation(team)
  if (cv == null || knownStability(team) === null)
    return <span aria-label="Stability unavailable">—</span>
  return (
    <span className="inline-flex flex-col">
      <span className="font-semibold">{team.stabilityRank}</span>
      <span className="text-xs font-normal text-secondary-wh40k tabular-nums">
        {precise.format(cv)}% CV
      </span>
    </span>
  )
}
export function Damage({ team }: { team: TeamComposition }) {
  return (
    <span className="inline-flex flex-col tabular-nums">
      <span className="text-sm font-bold text-primary-wh40k">
        {measured(team.avgDamage)}
      </span>
      <span className="text-xs font-normal text-secondary-wh40k">
        P90 {measured(team.observed?.p90)}
      </span>
    </span>
  )
}
export function Measures({
  team,
  expanded = false
}: {
  team: TeamComposition
  expanded?: boolean
}) {
  const stats = [
    ['Avg. damage', <Damage key="damage" team={team} />],
    ['Battles', measured(team.battlesCount)],
    ['Stability', <Stability key="stability" team={team} />],
    ...(expanded
      ? [
          ['Min. damage', measured(team.observed?.minimum)],
          ['Max. damage', measured(team.maxDamage > 0 ? team.maxDamage : null)]
        ]
      : []),
    ['Players', measured(reportedCount(team, 'players'))],
    ['Guilds', measured(reportedCount(team, 'guilds'))]
  ] as const
  return (
    <dl
      className={
        'grid min-w-0 grid-cols-6 gap-x-1.5 gap-y-2 border-t border-(--card-border) pt-2 ' +
        (expanded ? 'sm:grid-cols-7' : 'sm:grid-cols-5')
      }
    >
      {stats.map(([label, value], i) => (
        <div
          key={String(label)}
          className={
            'min-w-0 sm:col-span-1 ' + (i < 3 ? 'col-span-2' : 'col-span-3')
          }
        >
          <dt className="text-xs text-secondary-wh40k">{label}</dt>
          <dd className="text-sm font-semibold wrap-anywhere tabular-nums">
            {value}
          </dd>
        </div>
      ))}
    </dl>
  )
}

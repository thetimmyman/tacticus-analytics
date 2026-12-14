'use client'

import { formatNumber } from '@tacticus/app-core/formatters'
import type { MetaTeamProgression } from '../types'
import { resolveMetaTeamKey } from './personal-potential-model'

export function PersonalPotentialMetaTeamSelect({
  selected,
  teams,
  rankings,
  onSelect
}: {
  selected: MetaTeamProgression
  teams: MetaTeamProgression[]
  rankings: Map<string, number>
  onSelect: (key: string) => void
}) {
  const name = selected.meta_team || 'Custom team'
  const status = selected.worst_state
  const ordered = Array.from(teams).sort(
    (a, b) =>
      (rankings.get(resolveMetaTeamKey(a.meta_team)) ?? 0) -
      (rankings.get(resolveMetaTeamKey(b.meta_team)) ?? 0)
  )
  return (
    <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
      <label className="flex min-w-0 grow flex-wrap items-center gap-1.5 text-sm font-medium sm:grow-0">
        Team category
        <select
          className="min-h-11 min-w-0 max-w-full grow rounded-lg border border-(--card-border) bg-(--dropdown-bg-solid) pl-2 text-sm text-primary-wh40k sm:max-w-72"
          value={resolveMetaTeamKey(selected.meta_team)}
          onChange={(e) => onSelect(e.target.value)}
        >
          {ordered.map((team) => {
            const key = resolveMetaTeamKey(team.meta_team)
            return (
              <option key={key} value={key}>
                #{rankings.get(key)} {team.meta_team || 'Custom team'}
                {team.target_team
                  ? ` · ${formatNumber(team.target_team.damage_p90)} P90`
                  : ''}
              </option>
            )
          })}
        </select>
      </label>
      <p
        role="status"
        className="min-w-0 text-xs wrap-anywhere text-secondary-wh40k"
      >
        <strong>{name}</strong> ·{' '}
        {selected.is_buildable ? 'In your roster' : 'Missing units'}
        {status && ' · ' + (status === 'Invalid' ? 'Strength unknown' : status)}
      </p>
    </div>
  )
}

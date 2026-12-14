'use client'

import { useRef } from 'react'
import { Panel } from '@tacticus/ui-kit'
import { RotateCcw, Trophy } from 'lucide-react'
import TeamCompositionDisplay from '@/app/components/TeamCompositionDisplay'
import { BarMeter } from '@/app/components/ui/BarMeter'
import { formatNumber } from '../utils/playbook-helpers'
import type { GuideLineup, useGuideTeams } from './useGuideTeams'

const retryClass =
  'inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-(--card-border) bg-(--card-bg) px-3 text-sm font-semibold text-primary-wh40k hover:bg-(--hover-bg)'

function Lineup({
  team,
  peak,
  highest
}: {
  team: GuideLineup
  peak: number
  highest: boolean
}) {
  const [names, machine] = team.team_composition?.split(' + ') ?? []
  const heroes =
    names
      ?.split(',')
      .map((name) => name.trim())
      .filter(Boolean) ?? []
  const numbers = [
    ['Average', team.damage_avg],
    ['P75', team.damage_p75],
    ['P90', team.damage_p90]
  ] as const
  return (
    <li
      className={
        '@container/lineup row-span-4 grid min-w-0 grid-rows-subgrid gap-2 rounded-lg border p-2.5 ' +
        (highest
          ? 'border-[color-mix(in_srgb,var(--accent)_60%,var(--card-border))] bg-[color-mix(in_srgb,var(--accent)_7%,transparent)]'
          : 'border-(--card-border) bg-(--bg-secondary)')
      }
    >
      <div className="flex min-w-0 flex-wrap items-start justify-between gap-x-2 gap-y-1">
        <h4 className="text-sm leading-snug font-bold wrap-anywhere text-primary-wh40k">
          {team.meta_team || 'Unclassified team'}
        </h4>
        {highest && (
          <span className="inline-flex items-center gap-1 text-xs font-semibold text-primary-wh40k">
            <Trophy aria-hidden className="size-3.5 text-(--accent)" />
            Top P90
          </span>
        )}
      </div>
      <div aria-hidden>
        {heroes.length > 0 && (
          <TeamCompositionDisplay
            iconSize={34}
            className="flex-wrap [&_img]:aspect-square"
            heroDetails={JSON.stringify(heroes.map((unitId) => ({ unitId })))}
            machineOfWarDetails={
              machine ? JSON.stringify({ unitId: machine.trim() }) : null
            }
          />
        )}
      </div>
      <p className="text-xs leading-snug wrap-anywhere text-secondary-wh40k">
        {team.team_composition || 'Lineup unavailable'}
      </p>
      <div className="self-end space-y-2">
        <dl className="grid grid-cols-3 gap-1 border-t border-(--card-border) pt-2 text-xs tabular-nums text-secondary-wh40k">
          {numbers.map(([label, value]) => (
            <div className="min-w-0 last:text-end even:text-center" key={label}>
              <dt className="font-mono text-micro font-semibold uppercase tracking-[0.08em]">
                {label}
              </dt>
              <dd className="mt-0.5 font-mono font-semibold wrap-anywhere text-primary-wh40k @min-[17rem]/lineup:text-sm">
                {value == null ? (
                  <>
                    <span aria-hidden>—</span>
                    <span className="sr-only">Unavailable</span>
                  </>
                ) : (
                  formatNumber(Math.round(value))
                )}
              </dd>
            </div>
          ))}
        </dl>
        {peak > 0 && team.damage_p90 != null ? (
          <BarMeter
            value={(team.damage_p90 / peak) * 100}
            ariaLabel={
              (team.meta_team || 'Team') +
              ' P90 as a share of the highest displayed P90'
            }
            size="xs"
            animate={false}
          />
        ) : (
          <div className="h-1.5" aria-hidden />
        )}
        <p className="flex min-w-0 flex-wrap justify-between gap-x-2 text-xs tabular-nums text-secondary-wh40k">
          {team.attack_count != null && (
            <span>{formatNumber(team.attack_count)} attacks</span>
          )}
          {team.season && <span>Season {team.season}</span>}
        </p>
      </div>
    </li>
  )
}

export function RaidTeamsSection({
  teams
}: {
  teams: ReturnType<typeof useGuideTeams>
}) {
  const picker = useRef<HTMLDivElement>(null)
  const reset = () => {
    teams.reset()
    requestAnimationFrame(() => {
      picker.current
        ?.querySelector<HTMLButtonElement>(
          'button[aria-pressed=true]:enabled,button[aria-pressed=false]'
        )
        ?.focus({ preventScroll: true })
    })
  }
  const peak = Math.max(
    0,
    ...teams.groups.flatMap((group) =>
      group.teams.map((team) => team.damage_p90 ?? 0)
    )
  )
  return (
    <div className="@container/teams min-w-0 space-y-(--kit-gap)">
      {teams.available.length > 0 && (
        <div
          ref={picker}
          className="grid min-w-0 grid-cols-4 flex-wrap items-center gap-1.5 @min-[22.875rem]/teams:flex @min-[22.875rem]/teams:gap-0.5 @min-[25rem]/teams:gap-1.5"
          role="group"
          aria-label="Select stages"
        >
          <span className="mr-1 hidden text-xs font-semibold text-secondary-wh40k @min-[34rem]/teams:inline">
            Stages
          </span>
          {teams.available.map((stage) => {
            const on = teams.selected.includes(stage)
            return (
              <button
                key={stage}
                type="button"
                aria-pressed={on}
                disabled={on && teams.selected.length === 1}
                onClick={() => teams.toggle(stage)}
                className={
                  'inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg border px-2 text-sm font-semibold tabular-nums text-primary-wh40k ' +
                  (on
                    ? 'border-accent-wh40k bg-[color-mix(in_srgb,var(--accent)_16%,var(--card-bg))] shadow-[inset_0_-3px_var(--accent)] disabled:cursor-default'
                    : 'border-(--card-border) bg-(--card-bg) hover:bg-(--hover-bg)')
                }
              >
                {stage}
              </button>
            )
          })}
          {teams.available.length > 1 && (
            <button
              type="button"
              disabled={teams.isDefault}
              className={
                retryClass +
                ' min-w-11 justify-center @max-[34rem]/teams:px-1 disabled:cursor-default disabled:opacity-50 @min-[34rem]/teams:px-3'
              }
              aria-label="Reset stages"
              title="Reset stages"
              onClick={reset}
            >
              <RotateCcw aria-hidden className="size-4" />
              <span className="hidden @min-[34rem]/teams:inline">
                Reset stages
              </span>
            </button>
          )}
        </div>
      )}
      {teams.loading && (
        <p role="status" className="py-3 text-sm text-secondary-wh40k">
          Loading teams
          {teams.missing.length ? ' for ' + teams.missing.join(', ') : ''}…
        </p>
      )}
      {teams.error && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-2 text-sm text-primary-wh40k"
        >
          Couldn’t load teams
          {teams.missing.length ? ' for ' + teams.missing.join(', ') : ''}.
          <button className={retryClass} type="button" onClick={teams.retry}>
            Retry teams
          </button>
        </div>
      )}
      {!teams.loading && !teams.error && !teams.groups.length && (
        <p className="py-3 text-sm text-secondary-wh40k">
          No teams have enough recorded attacks yet.
        </p>
      )}
      {teams.groups.some((group) => group.teams.length > 0) && (
        <p className="text-xs leading-relaxed text-secondary-wh40k">
          Damage per attack · 20+ attacks per lineup. P75 and P90 show the 75th
          and 90th percentiles. Bars compare P90 across stages.
        </p>
      )}
      {teams.groups.map((group) => {
        const best = Math.max(
          0,
          ...group.teams.map((team) => team.damage_p90 ?? 0)
        )
        return (
          <Panel title={'Stage ' + group.rarity_set} key={group.rarity_set}>
            {group.teams.length > 0 ? (
              <ul className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,15rem),1fr))] gap-(--kit-gap)">
                {group.teams.map((team, index) => (
                  <Lineup
                    key={team.team_hash ?? index}
                    team={team}
                    peak={peak}
                    highest={
                      best > 0 &&
                      group.teams.length > 1 &&
                      team.damage_p90 === best
                    }
                  />
                ))}
              </ul>
            ) : (
              <p className="text-sm text-secondary-wh40k">
                No teams with at least 20 attacks for this stage.
              </p>
            )}
          </Panel>
        )
      })}
    </div>
  )
}

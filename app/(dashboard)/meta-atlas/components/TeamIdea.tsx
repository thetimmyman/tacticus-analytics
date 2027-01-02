'use client'

import { useId, useState } from 'react'
import { ChevronDown, ChevronUp } from 'lucide-react'
import { Button } from '@tacticus/ui-kit'
import { formatNumber } from '@tacticus/app-core/formatters'
import type { PersonalPotentialViewProps } from './personal-potential-model'
import type { BossData } from '../types'
import { previewLineup } from '../utils/team-ideas'
import { AtlasLineup } from './AtlasLineup'
import { PersonalPotentialView } from './PersonalPotentialView'

type Props = Omit<PersonalPotentialViewProps, 'data'> & {
  data: BossData
  onPlanOpen?: () => void
  onRetry?: () => unknown
  refreshing?: boolean
}

/** Keep the floor query and the path renderer out of closed previews. */
export function TeamIdea({
  data,
  heroMappings,
  hasBattleHistory,
  onPlanOpen,
  onRetry,
  refreshing,
  ...rest
}: Props) {
  const [open, setOpen] = useState(false)
  const id = useId()
  const preview = previewLineup(data, hasBattleHistory)
  const target = data.target_team_info
  const boss = data.encounter_index
    ? `Prime ${data.encounter_index} · ${data.boss_name}`
    : 'Main boss'
  const actionLabel = `${data.rarity_set} ${data.parentBossName || data.boss_type} · ${boss}`
  const compare =
    target?.composition &&
    target.composition !== preview?.composition &&
    !data.progression_error
  const hasPlan = Boolean(
    data.best_buildable_team ||
    data.best_buildable_info ||
    data.target_team ||
    target ||
    data.meta_team_progressions?.length ||
    data.current_team_info ||
    data.current_team
  )
  return (
    <div className="min-w-0 space-y-2">
      <div
        className={`grid min-w-0 items-center gap-(--kit-gap) lg:grid-cols-[minmax(0,1fr)_auto] ${compare ? 'xl:grid-cols-[1fr_1fr_auto]' : ''}`}
      >
        <div className="min-w-0 space-y-1.5">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
            <span className="font-semibold wrap-anywhere">{boss}</span>
            {preview && (
              <span className="text-xs text-secondary-wh40k">
                {preview.label}
              </span>
            )}
            {preview?.damage != null && (
              <span className="text-xs tabular-nums">
                <strong className="text-(--accent)">
                  {formatNumber(preview.damage)}
                </strong>{' '}
                typical damage
              </span>
            )}
          </div>
          {preview && (
            <AtlasLineup
              rec={{ team_composition: preview.composition }}
              heroMappings={heroMappings}
              label={preview.label + ' for ' + boss}
            />
          )}
        </div>
        {compare && (
          <div className="hidden min-w-0 space-y-1.5 border-l border-(--card-border) pl-4 xl:block">
            <p className="flex flex-wrap items-baseline gap-x-2 text-sm">
              <span className="font-semibold wrap-anywhere">
                Target · {target.meta_team || 'Custom'}
              </span>
              <span className="text-xs">
                <strong className="text-(--accent)">
                  {formatNumber(target.damage)}
                </strong>{' '}
                typical damage
              </span>
            </p>
            <AtlasLineup
              rec={{ team_composition: target.composition }}
              heroMappings={heroMappings}
              label={'Target for ' + boss}
            />
          </div>
        )}
        {data.progression_error ? (
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <span role="status">Plan unavailable for this fight.</span>
            {onRetry && (
              <Button
                variant="outline"
                className="min-h-11 text-sm"
                onClick={() => void onRetry()}
                disabled={refreshing}
              >
                {refreshing ? 'Retrying…' : 'Retry plan'}
              </Button>
            )}
          </div>
        ) : hasPlan ? (
          <div className="flex flex-wrap items-center justify-between gap-2 lg:justify-end lg:gap-4">
            {target && (
              <div
                className={`min-w-0 text-xs text-secondary-wh40k ${compare ? 'xl:hidden' : ''}`}
              >
                <p className="wrap-anywhere">
                  Target · {target.meta_team || 'Custom'}
                </p>
                <p className="text-sm text-primary-wh40k tabular-nums">
                  <strong>{formatNumber(target.damage)}</strong> typical
                </p>
              </div>
            )}
            <Button
              variant="outline"
              aria-expanded={open}
              aria-controls={open ? id : undefined}
              aria-label={`${open ? 'Close' : 'Open'} plan for ${actionLabel}`}
              onClick={() => {
                if (!open) onPlanOpen?.()
                setOpen(!open)
              }}
              className="min-h-11 gap-1 text-sm"
            >
              {open ? 'Close plan' : 'Open plan'}
              {open ? (
                <ChevronUp aria-hidden className="size-4" />
              ) : (
                <ChevronDown aria-hidden className="size-4" />
              )}
            </Button>
          </div>
        ) : (
          <p className="text-sm text-secondary-wh40k">
            No personal plan for this fight yet.
          </p>
        )}
      </div>
      {open && hasPlan && !data.progression_error && (
        <div
          id={id}
          role="region"
          aria-label={'Plan for ' + actionLabel}
          className="min-w-0 border-t border-(--card-border) pt-(--kit-pad)"
        >
          <PersonalPotentialView
            {...rest}
            data={data}
            heroMappings={heroMappings}
            hasBattleHistory={hasBattleHistory}
          />
        </div>
      )}
    </div>
  )
}

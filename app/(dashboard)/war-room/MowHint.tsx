'use client'

import { useMemo, useState } from 'react'
import { Badge, Button } from '@tacticus/ui-kit'
import {
  formatCount,
  mowAdvice,
  mowName,
  teamTypeOf,
  type MetaInsightsSnapshot
} from '@/app/lib/war/meta-insights/meta-insights'
import type { MetaTeam } from './types'

const pct = (rate: number) => `${Math.round(rate * 100)}%`

/**
 * Team type plus, when the live meta counts show a better MoW for that type,
 * a one-line suggestion. Officers can apply it in one click.
 */
export default function MowHint({
  team,
  snapshot,
  onUseMow
}: {
  team: MetaTeam
  /** Null while the meta counts load or when none have been built. */
  snapshot: MetaInsightsSnapshot | null
  onUseMow?: (team: MetaTeam, unitId: string) => Promise<void>
}) {
  const teamType = useMemo(() => teamTypeOf(team), [team])
  const advice = useMemo(
    () => (snapshot ? mowAdvice(team, snapshot) : null),
    [team, snapshot]
  )
  const [state, setState] = useState<'idle' | 'saving' | 'error'>('idle')
  if (!teamType) return null

  const verb = team.side === 'offense' ? 'clear' : 'held'
  const best = advice?.best
  return (
    <div className="mt-1 flex max-w-xs flex-wrap items-center gap-1.5 text-xs leading-snug text-(--text-secondary)">
      <Badge
        variant="secondary"
        className="px-1.5 py-0 text-[11px] font-normal"
      >
        {teamType}
      </Badge>
      {advice && best ? (
        <span
          title={`${mowName(best.unitId)}: ${formatCount(best.battles)} battles with ${teamType} teams${
            advice.current
              ? `; ${mowName(advice.current.unitId)}: ${formatCount(advice.current.battles)} battles`
              : ''
          }`}
        >
          Try{' '}
          <strong className="text-primary-wh40k">{mowName(best.unitId)}</strong>{' '}
          · {pct(best.rate)} {verb}
          {advice.current
            ? ` vs ${pct(advice.current.rate)} with ${mowName(advice.current.unitId)}`
            : ''}{' '}
          <span
            className={
              advice.confidence === 'clear'
                ? 'text-[10.5px] font-semibold uppercase tracking-wide text-green-500'
                : 'text-[10.5px] font-semibold uppercase tracking-wide text-amber-500'
            }
          >
            {advice.confidence === 'clear' ? 'clear gap' : 'worth testing'}
          </span>
          {onUseMow ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="ml-1.5 h-6 px-2 text-xs"
              disabled={state === 'saving'}
              aria-label={`Use ${mowName(best.unitId)} as the MoW for ${team.name}`}
              onClick={async () => {
                setState('saving')
                try {
                  await onUseMow(team, best.unitId)
                  setState('idle')
                } catch {
                  setState('error')
                }
              }}
            >
              {state === 'saving' ? 'Saving…' : 'Use'}
            </Button>
          ) : null}
          {state === 'error' ? (
            <span role="alert" className="ml-1.5 text-red-500">
              Couldn’t save
            </span>
          ) : null}
        </span>
      ) : null}
    </div>
  )
}

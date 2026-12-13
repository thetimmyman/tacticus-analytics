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
 * a one-line suggestion. Officers can review a change before saving it.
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
    <div className="mt-1 flex max-w-xs flex-wrap items-center gap-1.5 text-xs leading-snug text-secondary-wh40k">
      <Badge
        variant="secondary"
        className="px-1.5 py-0 text-[11px] font-normal"
      >
        {teamType}
      </Badge>
      {advice && best ? (
        <span className="min-w-0 wrap-anywhere">
          Try{' '}
          <strong className="text-primary-wh40k">{mowName(best.unitId)}</strong>{' '}
          · {pct(best.rate)} {verb} over {formatCount(best.battles)} battles
          {advice.current
            ? ` vs ${pct(advice.current.rate)} with ${mowName(advice.current.unitId)} over ${formatCount(advice.current.battles)} battles`
            : ''}{' '}
          <span className="font-medium text-primary-wh40k">
            {advice.confidence === 'clear' ? 'clear gap' : 'worth testing'}
          </span>
          {onUseMow ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="mt-1 min-h-11 min-w-11 gap-1 px-2 text-xs"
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
              {state === 'saving' ? 'Saving…' : 'Use ' + mowName(best.unitId)}
            </Button>
          ) : null}
          {state === 'error' ? (
            <span
              role="alert"
              className="ml-1.5 font-semibold text-primary-wh40k"
            >
              Couldn’t save
            </span>
          ) : null}
        </span>
      ) : null}
    </div>
  )
}

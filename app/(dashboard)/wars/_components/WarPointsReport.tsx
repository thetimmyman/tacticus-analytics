'use client'

import { useMemo } from 'react'
import { Check, ChevronDown, Minus } from 'lucide-react'
import { Panel, Button } from '@tacticus/ui-kit'
import { SeasonRecap } from '@/app/components/season-recap/SeasonRecap'
import { warBoard } from '@/app/lib/war/war-recap'
import { formatUtcDateShort } from '@/app/lib/season-date/date-format'
import {
  buildWarPointsScore,
  type WarAnalyticsData
} from './_hooks/useWarAnalyticsData'
import { WarPointsTable } from './WarPointsTable'
import { scoreline, opponent, result } from './metric-values'

export function WarPointsReport({
  guildCode,
  data,
  excluded,
  change
}: {
  guildCode: string
  data: WarAnalyticsData
  excluded: Set<string>
  change: (value: Set<string>) => void
}) {
  const { wars, attempts, allMembers, warPoints } = data
  const selected = wars.filter((w) => !excluded.has(w.war_id))
  const points = useMemo(
    () =>
      excluded.size
        ? buildWarPointsScore(
            attempts.filter((a) => !excluded.has(a.war_id)),
            allMembers
          )
        : warPoints,
    [attempts, allMembers, warPoints, excluded]
  )
  function toggle(id: string) {
    const next = new Set(excluded)
    if (next.has(id)) next.delete(id)
    else next.add(id)
    change(next)
  }
  const missing = attempts.filter(
    (a) =>
      a.is_guild_member === true &&
      !excluded.has(a.war_id) &&
      a.attempt_result == null
  ).length
  return (
    <>
      <Panel
        title="War Points"
        headingLevel={2}
        meta="Choose which wars count for this score and its recap."
        actions={
          <SeasonRecap
            guildCode={guildCode}
            disabled={!points.totalAttempts || !selected.length}
            build={(guild) =>
              warBoard(guild, selected, wars.length, points.players)
            }
          />
        }
      >
        <details className="group rounded-lg border border-(--card-border) px-2 text-sm">
          <summary className="flex min-h-11 cursor-pointer list-none flex-wrap items-center justify-between gap-x-2 font-semibold hover:underline">
            <span>Choose wars</span>
            <span className="flex items-center gap-1 text-secondary-wh40k">
              {selected.length} of {wars.length} included
              <ChevronDown
                aria-hidden="true"
                className="size-4 group-open:rotate-180"
              />
            </span>
          </summary>
          <div className="mb-2 flex flex-wrap gap-2 border-t border-(--card-border) pt-2">
            <Button
              type="button"
              className="min-h-11 text-sm"
              variant="outline"
              disabled={!excluded.size}
              onClick={() => change(new Set())}
            >
              Include all
            </Button>
            <Button
              type="button"
              className="min-h-11 text-sm"
              variant="outline"
              disabled={!selected.length}
              onClick={() => change(new Set(wars.map((w) => w.war_id)))}
            >
              Clear selection
            </Button>
          </div>
          <div className="grid gap-2 pb-2 md:grid-cols-2 xl:grid-cols-3">
            {wars.map((w) => {
              const on = !excluded.has(w.war_id)
              const Icon = on ? Check : Minus
              return (
                <button
                  key={w.war_id}
                  type="button"
                  aria-pressed={on}
                  onClick={() => toggle(w.war_id)}
                  className="flex min-h-11 min-w-0 items-center gap-2 rounded-lg border border-(--card-border) p-2 text-left hover:bg-(--hover-bg) aria-pressed:border-(--accent)"
                >
                  <span
                    className={`grid size-5 shrink-0 place-items-center rounded ${on ? 'bg-accent-wh40k text-on-accent-wh40k' : 'border border-(--card-border) text-secondary-wh40k'}`}
                  >
                    <Icon aria-hidden="true" className="size-3.5" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <strong className="block font-semibold wrap-anywhere">
                      {opponent(w)}
                    </strong>
                    <span className="block text-xs text-secondary-wh40k">
                      {formatUtcDateShort(w.war_end_date)} · {result(w)}
                    </span>
                  </span>
                  <span className="text-xs tabular-nums">{scoreline(w)}</span>
                </button>
              )
            })}
          </div>
        </details>
        {missing > 0 && (
          <p className="mt-2 text-xs text-secondary-wh40k">
            {missing} {missing === 1 ? 'attack has' : 'attacks have'} no
            recorded result. War Points infers success when the battle shows no
            sign of failure.
          </p>
        )}
        {selected.length === 0 && (
          <p role="status" className="mt-3 text-sm">
            Select at least one war to calculate points.
          </p>
        )}
      </Panel>
      {selected.length > 0 && (
        <WarPointsTable
          warPoints={points}
          deselectedCount={wars.length - selected.length}
          warsCount={wars.length}
        />
      )}
    </>
  )
}

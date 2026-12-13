'use client'

import { Button } from '@tacticus/ui-kit'
import { ChevronDown, RotateCcw } from 'lucide-react'
import { autoAssign, clearLayout } from './zone-plan'
import type { PlanningTeam } from './ZoneAssignment'

export function ZonePlannerActions({
  team,
  signedOnly
}: {
  team: PlanningTeam
  signedOnly: boolean
}) {
  const { eligible, zones, draft } = team
  const { plan, change, dirty, changes, open, canUndo, undo } = draft
  const count = changes.length
  const existing = zones.some((z) => plan.get(z.zoneId)?.length)
  return (
    <div className="ml-auto flex min-w-0 flex-wrap items-start gap-2 has-[details[open]]:basis-full">
      <details className="group min-w-0 open:basis-full">
        <summary className="flex min-h-11 w-fit cursor-pointer list-none items-center gap-2 rounded-lg border border-(--card-border) px-3 text-sm font-semibold hover:bg-(--hover-bg)">
          Plan tools
          <ChevronDown className="size-4 group-open:rotate-180" aria-hidden />
        </summary>
        <div className="mt-2 space-y-2 rounded-lg border border-(--card-border) p-2">
          <p className="text-xs text-secondary-wh40k">
            Fill pairs the highest-level available{' '}
            {signedOnly ? 'signed-up ' : ''}players with the most demanding open
            slots. Rebuild replaces this layout. Players assigned to other
            layouts stay there.
          </p>
          <div className="flex flex-wrap gap-2">
            <Button
              className="min-h-11"
              type="button"
              variant="outline"
              disabled={!eligible.length}
              onClick={() =>
                change(
                  autoAssign(plan, zones, eligible, 'fill'),
                  'Filled open positions in the draft.'
                )
              }
            >
              Fill openings
            </Button>
            <Button
              className="min-h-11"
              type="button"
              variant="outline"
              disabled={!eligible.length}
              onClick={() =>
                change(
                  autoAssign(plan, zones, eligible, 'replace'),
                  'Rebuilt the draft for this layout.'
                )
              }
            >
              Rebuild layout
            </Button>
            <Button
              className="min-h-11"
              type="button"
              variant="outline"
              disabled={!existing}
              onClick={() =>
                change(
                  clearLayout(plan, zones),
                  'Cleared the draft for this layout.'
                )
              }
            >
              Clear layout
            </Button>
          </div>
        </div>
      </details>
      {dirty && (
        <>
          <Button
            type="button"
            variant="outline"
            disabled={!canUndo}
            className="min-h-11"
            onClick={undo}
          >
            <RotateCcw aria-hidden className="size-4" />
            Undo
          </Button>
          <Button
            type="button"
            variant="outline"
            className="min-h-11"
            onClick={() => open('discard')}
          >
            Discard
          </Button>
          <Button
            type="button"
            disabled={draft.busy}
            className="min-h-11"
            onClick={() => open('review')}
          >
            Review {count} {count === 1 ? 'change' : 'changes'}
          </Button>
        </>
      )}
    </div>
  )
}

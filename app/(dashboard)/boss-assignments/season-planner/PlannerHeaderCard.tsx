'use client'

import { Archive, CalendarDays, Users } from 'lucide-react'
import { Jump } from './plan-controls'

export default function PlannerHeaderCard({
  hasStrategy,
  hasResults,
  savedCount
}: {
  hasStrategy: boolean
  hasResults: boolean
  savedCount: number
}) {
  return (
    <div
      id="planner-setup"
      tabIndex={-1}
      className="flex flex-wrap items-center justify-between gap-x-2"
    >
      <h2 className="text-lg font-bold tracking-tight text-primary-wh40k">
        Season planner
      </h2>
      <nav
        aria-label="Season planner"
        className="flex min-w-0 items-center gap-0.5"
      >
        {hasResults ? (
          <Jump to="schedule">
            <CalendarDays size={15} aria-hidden="true" />
            Results
          </Jump>
        ) : null}
        <Jump to="saved">
          <Archive size={15} aria-hidden="true" />
          Saved{savedCount ? ' ' + savedCount : ''}
        </Jump>
        {hasStrategy ? (
          <Jump to="strategy">
            <Users size={15} aria-hidden="true" />
            Roster
          </Jump>
        ) : null}
      </nav>
    </div>
  )
}

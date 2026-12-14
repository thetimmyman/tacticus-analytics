'use client'
import { useState } from 'react'
import { ChevronDown } from 'lucide-react'
import { Panel } from '@tacticus/ui-kit'
export function BossLeaderboardsCalculationsFAQ() {
  const [open, setOpen] = useState(false)
  return (
    <Panel flush>
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        className="flex min-h-11 w-full items-center justify-between gap-2 rounded-xl px-(--kit-pad) py-2 text-left text-sm font-semibold text-primary-wh40k hover:bg-(--hover-bg)"
      >
        How Boss Leaderboards Work - Detailed Calculations
        <ChevronDown
          aria-hidden
          className={
            'size-4 shrink-0 transition-transform ' + (open ? 'rotate-180' : '')
          }
        />
      </button>
      {open && (
        <div className="space-y-2 border-t border-(--card-border) p-(--kit-pad) text-sm text-secondary-wh40k">
          <h3 className="font-semibold text-primary-wh40k">
            Boss Leaderboards Overview
          </h3>
          <p>
            Each encounter is ranked separately for the selected season,
            difficulty and stage. A main boss and its primes have separate
            results.
          </p>
          <p>
            <strong>Max Damage</strong> takes the 100 highest positive battle
            hits, keeps the strongest hit for each player, team and machine
            combination, then lists up to 20 results. One player can appear more
            than once.
          </p>
          <p>
            <strong>Avg Damage</strong> ranks up to 20 players by their average
            qualifying hit. Finishing hits count when they meet the sweep
            criteria. The battle count shows how many attacks contributed. Ties
            use maximum damage.
          </p>
          <p>
            The team, date and lap describe the strongest hit available in the
            top 100. A player can have an average even if their best hit is
            outside that sample. Team categories depend on available character
            data.
          </p>
        </div>
      )}
    </Panel>
  )
}

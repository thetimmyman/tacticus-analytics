'use client'

import { useState } from 'react'
import { ChevronDown } from 'lucide-react'
import { Panel } from '@tacticus/ui-kit'

export function OverallLeaderboardCalculationsFAQ() {
  const [open, setOpen] = useState(false)
  return (
    <Panel flush>
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        className="flex min-h-11 w-full items-center justify-between gap-2 rounded-xl px-(--kit-pad) py-2 text-left text-sm font-semibold text-primary-wh40k hover:bg-(--hover-bg)"
      >
        How Overall Leaderboard Works - Detailed Calculations
        <ChevronDown
          aria-hidden
          className={
            'size-4 shrink-0 transition-transform ' + (open ? 'rotate-180' : '')
          }
        />
      </button>
      {open && (
        <div className="grid gap-4 border-t border-(--card-border) p-(--kit-pad) text-sm text-secondary-wh40k lg:grid-cols-3">
          <div className="space-y-1.5">
            <h3 className="font-semibold text-primary-wh40k">
              Performance Efficiency Algorithm
            </h3>
            <p>
              Each boss and difficulty has its own average. A hit of 65,000
              against a 50,000 average scores +30%. The battle score weights
              each matchup by the number of qualifying battles.
            </p>
            <p>
              Two battles at +30% and one at −10% give a score of +16.7%. The
              Battles column includes all battles, so the total can exceed the
              scoring sample.
            </p>
          </div>
          <div className="space-y-1.5">
            <h3 className="font-semibold text-primary-wh40k">
              Token weighting
            </h3>
            <p>
              Max and Avg use different participation benchmarks. Each scales
              the score relative to 100%. For example, +20% at 80% participation
              becomes −4% because 120% × 0.8 is 96%.
            </p>
            <p>
              Participation is capped at 100%. When token data is unavailable,
              the comparison uses battle counts instead.
            </p>
          </div>
          <div className="space-y-1.5">
            <h3 className="font-semibold text-primary-wh40k">Rank history</h3>
            <p>
              Rank follows the selected scoring method. Sorting or filtering
              keeps that rank. A player who changed guilds or names can have
              multiple rows, with only one ranked.
            </p>
            <p>
              History compares battle ranks. Moving from #8 to #3 is a rise of
              five places. The five-season average uses only recorded ranks from
              the previous five seasons.
            </p>
          </div>
        </div>
      )}
    </Panel>
  )
}

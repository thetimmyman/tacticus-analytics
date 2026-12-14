'use client'

import { useTransition, useState } from 'react'
import { ArrowDown, ArrowUp, RotateCcw } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { Panel, Button } from '@tacticus/ui-kit'
import { type Draft, teamMove, teamSlots } from './profile-draft'
import { inputStyle } from './EditProfileCoreFields'

const labels = ['Primary team', 'Secondary team', 'Tertiary team']

export function PreferredTeams({
  saved,
  draft,
  options,
  unavailable,
  change
}: {
  saved: Draft
  draft: Draft
  options: string[]
  unavailable: boolean
  change: (edits: Partial<Draft>) => void
}) {
  const [announcement, announce] = useState('')
  const [pending, retry] = useTransition()
  const router = useRouter()
  const choices = new Set(unavailable ? [] : options)
  const previous = teamSlots.some(
    (key) => !!draft[key] && !choices.has(draft[key])
  )
  const edited = teamSlots.some((key) => saved[key] !== draft[key])

  return (
    <Panel
      title="Preferred teams"
      headingLevel={2}
      meta="Rank up to three teams. This doesn’t change team membership."
    >
      <div className="space-y-2">
        {unavailable && (
          <div className="flex flex-wrap items-center gap-2 rounded-lg bg-(--bg-secondary) p-2">
            <p role="alert" className="min-w-0 flex-1 basis-36 text-sm">
              Team choices couldn’t load. Your selections are still here.
            </p>
            <Button
              type="button"
              className="min-h-11 text-sm"
              variant="outline"
              loading={pending}
              loadingText="Loading…"
              onClick={() => retry(() => router.refresh())}
            >
              Retry teams
            </Button>
          </div>
        )}
        {!unavailable && !choices.size && (
          <p className="text-sm text-secondary-wh40k">No teams are listed.</p>
        )}
        <div role="status" className="sr-only">
          {announcement}
        </div>
        {teamSlots.map((key, index) => {
          const active = draft[key]
          const stale = active && !choices.has(active)
          return (
            <div
              key={key}
              className="grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-end gap-1.5"
            >
              <div className="min-w-0">
                <label
                  htmlFor={key}
                  className="mb-1 flex items-center gap-1.5 text-sm font-semibold"
                >
                  <span
                    aria-hidden
                    className="inline-grid size-5 place-items-center rounded-md bg-(--hover-bg) text-xs tabular-nums text-(--accent)"
                  >
                    {index + 1}
                  </span>
                  {labels[index]}
                </label>
                <select
                  id={key}
                  className={
                    inputStyle +
                    ' [--select-arrow-space:1.5rem] [background-size:16px_16px] [background-position:right_4px_center]'
                  }
                  disabled={unavailable || (!active && !choices.size)}
                  value={active}
                  onChange={(e) => {
                    change({ [key]: e.target.value })
                    announce('')
                  }}
                >
                  <option value="">No preference</option>
                  {stale && <option value={active}>{active}</option>}
                  {[...choices].map((team) => (
                    <option
                      key={team}
                      value={team}
                      disabled={
                        active !== team &&
                        teamSlots.some((slot) => draft[slot] === team)
                      }
                    >
                      {team}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex gap-1">
                {([-1, 1] as const).map((delta) => {
                  const neighbor = teamSlots[index + delta]
                  const other = neighbor ? draft[neighbor] : ''
                  const Icon = delta === -1 ? ArrowUp : ArrowDown
                  if (!neighbor)
                    return (
                      <span
                        aria-hidden
                        key={delta}
                        className="grid size-11 place-items-center rounded-md border border-(--card-border) opacity-30"
                      >
                        <Icon className="size-4" />
                      </span>
                    )
                  const blocked =
                    unavailable ||
                    active === other ||
                    !!stale ||
                    !!(other && !choices.has(other))
                  return (
                    <Button
                      key={delta}
                      type="button"
                      variant="outline"
                      className="size-11 min-h-11 shrink-0 scroll-my-32 p-0!"
                      aria-label={
                        'Move ' +
                        labels[index]?.toLowerCase() +
                        (delta === -1 ? ' up' : ' down')
                      }
                      disabled={blocked || !active}
                      onClick={() => {
                        const next = teamMove(draft, index, delta)
                        change({ [key]: other, [neighbor]: next[neighbor] })
                        announce(
                          active +
                            ' moved to choice ' +
                            (index + delta + 1) +
                            '.'
                        )
                        document.getElementById(neighbor)?.focus()
                      }}
                    >
                      <Icon className="size-4 shrink-0" aria-hidden />
                    </Button>
                  )
                })}
              </div>
            </div>
          )
        })}
        {previous && !unavailable && (
          <p className="text-xs text-secondary-wh40k">
            An earlier choice is no longer listed. Keep it here, replace it or
            clear it.
          </p>
        )}
        {edited && (
          <Button
            type="button"
            variant="ghost"
            className="min-h-11 gap-2 px-2 text-sm"
            onClick={() => {
              change({
                primary_team: saved.primary_team,
                secondary_team: saved.secondary_team,
                tertiary_team: saved.tertiary_team
              })
              announce('Previous choices restored.')
              document.getElementById(teamSlots[0])?.focus()
            }}
          >
            <RotateCcw className="size-4" aria-hidden />
            Reset teams
          </Button>
        )}
      </div>
    </Panel>
  )
}

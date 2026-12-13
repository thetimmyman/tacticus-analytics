'use client'
import { Button, Panel } from '@tacticus/ui-kit'
import { ChartNoAxesColumn, Pencil, Plus, X } from 'lucide-react'
import { teamSize } from '@/app/lib/war/team-analysis'
import { LineupPortrait } from '../../_components/LineupPortrait'
import type { EnrichedRosterUnit } from '../../_components/lineup-editor-model'

type Props = {
  attackers: EnrichedRosterUnit[]
  ready: boolean
  editing: boolean
  remove: (index: number) => void
  find?: () => void
  clear: () => void
  toggle: () => void
}

export function AttackTeam({
  attackers,
  ready,
  editing,
  remove,
  clear,
  find,
  toggle
}: Props) {
  const label = attackers.length + ' of ' + teamSize
  return (
    <Panel className="bg-(--dropdown-bg-solid)">
      <div className="flex items-center justify-between gap-2 pb-2">
        <h2 className="font-semibold text-sm">Attackers</h2>
        <span
          role="status"
          className="text-xs font-medium tabular-nums text-secondary-wh40k"
        >
          {label} selected
        </span>
      </div>
      <ol
        aria-label="Selected attackers"
        className="mx-auto grid max-w-lg grid-cols-5 gap-1.5 sm:gap-2"
      >
        {Array.from({ length: teamSize }, (_, i) => {
          const hero = attackers[i]
          const name = hero?.name || hero?.id
          const art = hero && (
            <>
              <LineupPortrait unit={hero} details />
              <span className="mt-1 block text-xs font-semibold wrap-anywhere">
                {name}
              </span>
            </>
          )
          return (
            <li key={i} className="flex min-w-0 flex-col text-center">
              {hero ? (
                editing ? (
                  <button
                    type="button"
                    aria-label={'Remove ' + name}
                    onClick={() => remove(i)}
                    className="group relative block w-full rounded-md hover:bg-(--hover-bg) focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--primary)"
                  >
                    {art}
                    <span
                      aria-hidden
                      className="absolute top-0 right-0 flex size-5 items-center justify-center rounded-full border border-(--card-border) bg-(--dropdown-bg-solid) text-primary-wh40k group-hover:border-(--accent)"
                    >
                      <X className="size-3" strokeWidth={3} />
                    </span>
                  </button>
                ) : (
                  art
                )
              ) : i === attackers.length && find ? (
                <button
                  type="button"
                  aria-label="Find next attacker"
                  className="flex aspect-[190/247] w-full items-center justify-center rounded-md border border-dashed border-(--accent) bg-(--hover-bg) text-primary-wh40k hover:border-solid"
                  onClick={find}
                >
                  <Plus className="size-5" aria-hidden />
                </button>
              ) : (
                <span className="flex aspect-[190/247] w-full items-center justify-center rounded-md border border-dashed border-(--card-border) bg-(--bg-secondary) text-xs font-semibold text-secondary-wh40k">
                  <span className="sr-only">Empty slot </span>
                  {i + 1}
                </span>
              )}
            </li>
          )
        })}
      </ol>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        {editing && attackers.length > 0 && (
          <Button
            type="button"
            variant="outline"
            className="min-h-11 px-2 text-sm"
            onClick={clear}
          >
            Clear team
          </Button>
        )}
        <Button
          type="button"
          variant={editing ? 'default' : 'outline'}
          className="min-h-11 flex-1 gap-2 px-2 text-sm"
          disabled={editing && !ready}
          onClick={toggle}
        >
          {editing ? (
            <>
              <ChartNoAxesColumn className="size-4" aria-hidden />
              Analyze team
            </>
          ) : (
            <>
              <Pencil className="size-4" aria-hidden />
              Edit team
            </>
          )}
        </Button>
      </div>
    </Panel>
  )
}

'use client'
import { useEffect, useId, useRef, useState, type DragEvent } from 'react'
import { Plus } from 'lucide-react'
import { Panel } from '@tacticus/ui-kit'
import { zoneDisplayName, zoneShortName } from '@/app/lib/war/war-naming'
import {
  type PlanningTeam,
  type Selection,
  ZoneAssignment
} from './ZoneAssignment'
import { WarZoneIcon } from './WarZoneIcon'
import { capacity, movePlayer, placements } from './zone-plan'
import { PlayerName } from './zoneManagementShared'

const rarityTint = {
  common: 'bg-(--card-border)',
  uncommon: 'bg-(--success)',
  rare: 'bg-(--info)',
  epic: 'bg-violet-500',
  legendary: 'bg-amber-500'
}
export default function ZonePlanningBoard({ team }: { team: PlanningTeam }) {
  const { zones, draft, people, eligible } = team
  const { plan, enabled } = draft
  const roster = useId(),
    grid = useId()
  const [choice, select] = useState<Selection>()
  const [query, search] = useState('')
  const cells = useRef(new Map<string, HTMLButtonElement>())
  const destination = useRef<string | undefined>(undefined)
  useEffect(() => {
    if (choice || !destination.current) return
    cells.current.get(destination.current)?.focus()
    destination.current = undefined
  }, [choice])
  const unassigned = eligible.filter(
    (m) => !placements(plan, m.display_name).length
  )
  const visible = unassigned.filter((m) =>
    people
      .label(m.display_name)
      .toLowerCase()
      .includes(query.trim().toLowerCase())
  )
  const dragging = useRef<string | null>(null)
  const [over, highlight] = useState<string>()
  function begin(e: DragEvent, name: string) {
    if (!enabled || !people.byName.has(name)) {
      e.preventDefault()
      return
    }
    dragging.current = name
    e.dataTransfer.effectAllowed = 'move'
    e.dataTransfer.setData('text/plain', name)
  }
  function end() {
    dragging.current = null
    highlight(undefined)
  }
  function drop(e: DragEvent, id: string) {
    const name = dragging.current
    end()
    if (!enabled || !name || !people.byName.has(name)) return
    e.preventDefault()
    const current = plan.get(id) ?? []
    if (current.includes(name)) return
    if (current.length >= capacity) {
      draft.report(zoneDisplayName(id) + ' is full. No changes made.')
      return
    }
    draft.change(
      movePlayer(plan, name, id),
      people.label(name) + ' assigned to ' + zoneDisplayName(id) + '.'
    )
  }
  return (
    <div className="grid min-w-0 items-start gap-(--kit-gap) xl:grid-cols-[minmax(0,1fr)_16rem]">
      <Panel
        title="Zone positions"
        headingLevel={2}
        id={grid}
        tabIndex={-1}
        className="scroll-mt-16 [&>div:first-child]:items-center [&>div:first-child>div:first-child]:basis-32 [&>div:first-child>div:first-child]:grow [&>div:first-child>div:last-child]:basis-auto"
        meta={
          enabled ? (
            <span>
              Choose a zone to edit.
              <span className="hidden sm:inline">
                {' '}
                You can also drag names.
              </span>
            </span>
          ) : (
            'Select a zone for details.'
          )
        }
        actions={
          <a
            href={'#' + roster}
            className="inline-flex min-h-11 items-center text-sm font-semibold text-primary-wh40k underline underline-offset-4 xl:hidden"
          >
            Unassigned ({unassigned.length})
          </a>
        }
      >
        <ol className="grid grid-cols-3 gap-1.5 sm:gap-2">
          {zones.map((z) => {
            const id = z.zoneId
            const names = plan.get(id) ?? []
            const full = names.length >= capacity
            const hovered = over === id
            const short = zoneShortName(id)
            const name = zoneDisplayName(id)
            return (
              <li key={id}>
                <button
                  type="button"
                  aria-haspopup="dialog"
                  ref={(cell) => {
                    if (cell) cells.current.set(id, cell)
                    else cells.current.delete(id)
                  }}
                  onClick={() => select({ zoneId: id })}
                  onDragOver={(e) => {
                    if (!enabled || !dragging.current) return
                    e.preventDefault()
                    e.dataTransfer.dropEffect = 'move'
                    highlight(id)
                  }}
                  onDragLeave={(e) => {
                    if (!(
                      e.relatedTarget instanceof Node &&
                      e.currentTarget.contains(e.relatedTarget)
                    ))
                      highlight(undefined)
                  }}
                  onDrop={(e) => drop(e, id)}
                  className={
                    'flex h-full min-h-11 w-full scroll-mt-20 flex-col justify-between gap-1 rounded-lg border bg-(--bg-secondary) px-1 pt-1 pb-1.5 text-xs hover:border-(--accent) sm:p-2 sm:text-sm ' +
                    (hovered
                      ? full
                        ? 'border-(--danger) ring-2 ring-(--danger)'
                        : 'border-(--accent) ring-2 ring-(--accent)'
                      : 'border-(--card-border)')
                  }
                >
                  <span className="flex w-full flex-col items-center gap-0.5 sm:flex-row sm:gap-2 sm:text-left">
                    <WarZoneIcon zoneType={id} />
                    <span className="min-w-0">
                      <span className="block font-semibold wrap-anywhere">
                        <span className="sm:hidden">
                          {short}
                          {short !== name && (
                            <span className="sr-only"> · {name}</span>
                          )}
                        </span>
                        <span className="hidden sm:inline">{name}</span>
                      </span>
                      <span className="inline-flex items-center gap-1 text-xs text-secondary-wh40k capitalize">
                        <span
                          aria-hidden
                          className={
                            'size-1.5 rounded-full ' + rarityTint[z.baseRarity]
                          }
                        />
                        {z.baseRarity}
                      </span>
                    </span>
                  </span>
                  <span className="mt-auto grid w-full gap-1 border-t border-(--card-border) pt-1">
                    {Array.from(new Set(names)).map((person) => (
                      <span
                        key={person}
                        className="flex min-h-6 items-center justify-center sm:min-h-8 sm:justify-start [&>span]:flex-1 [&>span]:max-sm:text-center"
                        draggable={enabled && people.byName.has(person)}
                        onDragStart={(e) => begin(e, person)}
                        onDragEnd={end}
                      >
                        <PlayerName name={person} people={people} />
                      </span>
                    ))}
                    {!full && (
                      <span className="flex min-h-6 items-center justify-center gap-0.5 rounded border border-dashed border-(--card-border) text-xs font-medium text-secondary-wh40k sm:min-h-8">
                        {enabled && <Plus className="size-3" aria-hidden />}
                        {capacity - names.length} open
                      </span>
                    )}
                  </span>
                </button>
              </li>
            )
          })}
        </ol>
      </Panel>
      <Panel
        title="Unassigned players"
        headingLevel={2}
        id={roster}
        tabIndex={-1}
        className="scroll-mt-16 xl:sticky xl:top-16"
        meta={
          enabled
            ? 'Choose a player to find an open position.'
            : 'Players without a saved assignment.'
        }
      >
        <label className="block">
          <span className="sr-only">Find unassigned players</span>
          <input
            type="search"
            value={query}
            onChange={(e) => search(e.target.value)}
            className="min-h-11 w-full rounded-lg border border-(--card-border) bg-(--input-bg) px-2 text-base sm:text-sm"
            placeholder="Find a player"
          />
        </label>
        <p role="status" className="my-1.5 text-xs text-secondary-wh40k">
          {visible.length} of {unassigned.length} unassigned
        </p>
        {visible.length ? (
          <ul
            tabIndex={0}
            aria-label="Unassigned roster"
            className="grid max-h-[max(15rem,calc(100dvh_-_19rem))] gap-x-3 divide-y divide-(--card-border) overflow-y-auto p-0.5 sm:grid-cols-2 xl:grid-cols-1"
          >
            {visible.map((member) => {
              const name = member.display_name
              const content = (
                <>
                  <PlayerName name={name} people={people} large />
                  {people.signedUp.has(name) && (
                    <span className="block pl-9 text-xs text-secondary-wh40k">
                      Signed up
                    </span>
                  )}
                </>
              )
              return (
                <li key={name} className="text-sm">
                  {enabled ? (
                    <button
                      type="button"
                      aria-haspopup="dialog"
                      className="min-h-11 w-full rounded-lg px-1 py-1 text-left hover:bg-(--hover-bg)"
                      onClick={() => select({ player: name })}
                      draggable
                      onDragStart={(e) => begin(e, name)}
                      onDragEnd={end}
                    >
                      {content}
                    </button>
                  ) : (
                    <div className="py-2">{content}</div>
                  )}
                </li>
              )
            })}
          </ul>
        ) : (
          <p className="text-sm">
            {query ? 'No matching players.' : 'No unassigned players.'}
          </p>
        )}
        <a
          href={'#' + grid}
          className="inline-flex min-h-11 items-center text-sm font-medium underline underline-offset-4 xl:hidden"
        >
          Back to positions
        </a>
      </Panel>
      {choice && (
        <ZoneAssignment
          team={team}
          choice={choice}
          close={(id) => {
            destination.current = id
            select(undefined)
          }}
        />
      )}
    </div>
  )
}

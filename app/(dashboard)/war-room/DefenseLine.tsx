'use client'
import { useEffect, useRef, useState } from 'react'
import { ArrowDown, ArrowUp, Plus, Undo2, X } from 'lucide-react'
import { Button, Panel } from '@tacticus/ui-kit'
import { resolveHeroPortrait } from '@/app/lib/catalogs/hero-portrait-resolver'
import {
  DEFENCE_LINE_SLOTS,
  defenceLine,
  moveInLine,
  type PersonalTeam
} from '@/app/lib/war/personal-teams'
import { LineupPortrait } from '../wars/_components/LineupPortrait'
import type { TeamRoster } from './TeamDisplay'
import type { usePersonalTeams } from './hooks/usePersonalTeams'

type OrderChange = { from: string[]; to: string[] }
const same = (a: string[], b: string[]) =>
  a.length === b.length && a.every((v, i) => v === b[i])
const control =
  'inline-flex size-11 shrink-0 items-center justify-center rounded-lg border border-(--card-border) hover:bg-(--hover-bg) focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-(--primary) disabled:opacity-40'

function LinePortraits({
  team,
  catalog
}: {
  team: PersonalTeam
  catalog: TeamRoster['catalog']
}) {
  const cards = team.heroes.filter((h) => h.role !== 'mow').slice(0, 5)
  const names = team.heroes
    .map((h) => resolveHeroPortrait(h.unitId, catalog).displayName)
    .join(', ')
  return (
    <div className="flex min-w-0 items-center gap-0.5" title={names}>
      <span className="sr-only">{names}</span>
      {cards.map((h) => {
        const { hero, displayName, portraitUrl } = resolveHeroPortrait(
          h.unitId,
          catalog
        )
        return (
          <span key={h.unitId} className="w-8 min-w-0">
            <LineupPortrait
              unit={{
                id: hero?.unitId ?? h.unitId,
                name: displayName,
                portraitUrl
              }}
            />
          </span>
        )
      })}
      {cards.length < team.heroes.length && (
        <span aria-hidden className="px-0.5 text-xs font-semibold tabular-nums">
          +{team.heroes.length - cards.length}
        </span>
      )}
    </div>
  )
}

export function DefenseLine({
  teams,
  setLine,
  catalog,
  lineId,
  libraryId,
  disabled
}: {
  teams: PersonalTeam[]
  setLine: ReturnType<typeof usePersonalTeams>['setLine']
  catalog: TeamRoster['catalog']
  lineId: string
  libraryId: string
  disabled: boolean
}) {
  const [error, fail] = useState<{
    change: OrderChange
    message: string
    undo: boolean
  }>()
  const [undo, setUndo] = useState<OrderChange>()
  const [returnTo, setReturnTo] = useState<{ key: string; order?: string[] }>()
  const root = useRef<HTMLDivElement>(null)
  const line = defenceLine(teams)
  const placed = line.map((t) => t.id)
  const available = teams.filter(
    (t) => t.side === 'defense' && t.linePosition === null
  )
  const full = line.length >= DEFENCE_LINE_SLOTS
  const busy = disabled || setLine.isPending
  const possible = (change: OrderChange) =>
    same(placed, change.from) &&
    change.to.every((id) =>
      teams.some((t) => t.id === id && t.side === 'defense')
    )

  useEffect(() => {
    if (!returnTo || busy) return
    // A resolved mutation can precede the render with the new row order.
    if (
      returnTo.order &&
      !same(
        returnTo.order,
        defenceLine(teams).map((t) => t.id)
      )
    )
      return
    const pendingFocus = returnTo.key
    const find = (key: string) =>
      root.current?.querySelector<HTMLElement>(
        '[data-focus="' + key + '"]:not(:disabled)'
      )
    const other = pendingFocus.endsWith(':up')
      ? pendingFocus.replace(/:up$/, ':down')
      : pendingFocus.replace(/:down$/, ':up')
    const target = find(pendingFocus) ?? find(other) ?? root.current
    target?.focus()
    setReturnTo(undefined)
  }, [returnTo, busy, teams])

  async function apply(to: string[], focus = 'line', isUndo = false) {
    if (busy) return
    const change = { from: placed, to }
    fail(undefined)
    try {
      await setLine.mutateAsync(to)
      setUndo(isUndo ? undefined : { from: to, to: placed })
      setReturnTo({ key: focus, order: to })
    } catch (reason) {
      fail({
        change,
        undo: isUndo,
        message:
          reason instanceof Error
            ? reason.message
            : 'Could not save your defense line.'
      })
      setReturnTo({ key: 'retry' })
    }
  }
  const undoable = undo && possible(undo)
  const failed = error && !same(placed, error.change.to)
  return (
    <div
      ref={root}
      tabIndex={-1}
      id={lineId}
      className="min-w-0 scroll-mt-20 rounded-xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--primary)"
    >
      <Panel>
        <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
          <h2 className="text-base font-semibold">
            Defense line{' '}
            <span className="text-sm font-medium tabular-nums text-secondary-wh40k">
              {placed.length} / {DEFENCE_LINE_SLOTS}
            </span>
          </h2>
          <a
            href={'#' + libraryId}
            className="inline-flex min-h-11 items-center gap-1 rounded-md text-xs font-semibold hover:underline @min-[52rem]/teams:hidden"
          >
            My teams <ArrowUp className="size-4" aria-hidden />
          </a>
        </div>
        <div className="mt-2 grid grid-cols-5 gap-1" aria-hidden>
          {Array.from({ length: DEFENCE_LINE_SLOTS }, (_, i) => (
            <span
              key={i}
              className={
                'h-1.5 rounded-full ' +
                (i < placed.length ? 'bg-accent-wh40k' : 'bg-(--card-border)')
              }
            />
          ))}
        </div>
        <div className="flex min-h-11 items-center justify-between gap-2">
          <p role="status" className="text-xs text-secondary-wh40k">
            {setLine.isPending
              ? 'Saving…'
              : failed
                ? 'Review the order below.'
                : setLine.isSuccess
                  ? 'Line saved. Only you can see it.'
                  : 'Changes save automatically. Only you can see them.'}
          </p>
          {!busy && undoable && !failed && (
            <Button
              type="button"
              variant="ghost"
              className="min-h-11 shrink-0 gap-1 px-2 text-sm"
              onClick={() => void apply(undo.to, 'line', true)}
            >
              <Undo2 aria-hidden className="size-4" />
              Undo
            </Button>
          )}
        </div>
        {failed && (
          <div
            className="mb-2 flex flex-wrap items-center gap-2 rounded-lg border border-(--error-border) p-2"
            role="alert"
          >
            <p className="min-w-0 flex-1 basis-40 text-sm wrap-anywhere">
              {error.message}
              {!possible(error.change) &&
                ' The line has changed. Check it before moving a team.'}
            </p>
            {possible(error.change) ? (
              <Button
                type="button"
                variant="outline"
                data-focus="retry"
                className="min-h-11 text-sm"
                disabled={busy}
                onClick={() => void apply(error.change.to, 'line', error.undo)}
              >
                Try again
              </Button>
            ) : (
              <Button
                type="button"
                variant="ghost"
                className="min-h-11 text-sm"
                onClick={() => fail(undefined)}
              >
                Dismiss
              </Button>
            )}
          </div>
        )}
        {line.length ? (
          <ol
            aria-label="Defense line order"
            className="divide-y divide-(--card-border)"
          >
            {line.map((team, index) => (
              <li key={team.id} className="min-w-0 space-y-1 py-2">
                <div className="flex min-w-0 items-center gap-2">
                  <span className="inline-flex size-6 shrink-0 items-center justify-center rounded-md bg-accent-wh40k text-xs font-bold tabular-nums text-on-accent-wh40k">
                    <span className="sr-only">Position </span>
                    {index + 1}
                  </span>
                  <span className="min-w-0 text-sm font-semibold wrap-anywhere">
                    {team.name}
                  </span>
                </div>
                <div className="flex min-w-0 items-center justify-between gap-2">
                  <LinePortraits team={team} catalog={catalog} />
                  <div className="flex shrink-0 gap-1">
                    {(['up', 'down'] as const).map((direction) => {
                      const up = direction === 'up'
                      const Icon = up ? ArrowUp : ArrowDown
                      const key = team.id + ':' + direction
                      return (
                        <button
                          key={direction}
                          type="button"
                          className={control}
                          data-focus={key}
                          aria-label={'Move ' + team.name + ' ' + direction}
                          disabled={
                            busy ||
                            (up ? index === 0 : index === line.length - 1)
                          }
                          onClick={() =>
                            void apply(
                              moveInLine(placed, team.id, up ? -1 : 1),
                              key
                            )
                          }
                        >
                          <Icon className="size-4" aria-hidden />
                        </button>
                      )
                    })}
                    <button
                      type="button"
                      className={control}
                      disabled={busy}
                      aria-label={'Remove ' + team.name + ' from the line'}
                      title="Remove from line"
                      onClick={() =>
                        void apply(placed.filter((id) => id !== team.id))
                      }
                    >
                      <X className="size-4" aria-hidden />
                    </button>
                  </div>
                </div>
              </li>
            ))}
          </ol>
        ) : (
          <p className="rounded-lg border border-dashed border-(--card-border) p-3 text-sm text-secondary-wh40k">
            {available.length
              ? 'Add a defense team to start your line.'
              : 'Save a defense team in My teams to start your line.'}
          </p>
        )}
        {available.length > 0 && (
          <div className="mt-2 space-y-2">
            <h3 className="text-sm font-semibold">
              {full ? 'Line full' : 'Add to line'}
            </h3>
            {full ? (
              <p className="text-xs text-secondary-wh40k">
                Remove a team from the line to make space. It stays in My teams.
              </p>
            ) : (
              <div className="flex flex-wrap gap-1.5">
                {available.map((team) => (
                  <Button
                    key={team.id}
                    type="button"
                    variant="outline"
                    disabled={busy}
                    aria-label={'Add ' + team.name + ' to line'}
                    className="h-auto! min-h-11 max-w-full gap-1 px-2 text-left text-sm whitespace-normal!"
                    onClick={() =>
                      void apply([...placed, team.id], team.id + ':up')
                    }
                  >
                    <Plus aria-hidden className="size-4 shrink-0" />
                    <span className="min-w-0 wrap-anywhere">{team.name}</span>
                  </Button>
                ))}
              </div>
            )}
          </div>
        )}
      </Panel>
    </div>
  )
}

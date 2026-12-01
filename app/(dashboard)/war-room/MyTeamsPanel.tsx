'use client'

import { useEffect, useRef, useState } from 'react'
import {
  ArrowDown,
  ArrowUp,
  Pencil,
  Plus,
  RefreshCw,
  Trash2,
  X
} from 'lucide-react'
import {
  Button,
  Chip,
  EmptyState,
  Panel,
  SegmentedToggle,
  Spinner
} from '@tacticus/ui-kit'
import type { HeroCatalog } from '@/app/lib/catalogs'
import type { RosterHero } from '@/app/lib/hooks/shared/types'
import { ConfirmDialog } from '@/app/components/ui/ConfirmDialog'
import { InlineAlert } from '@/app/components/ui/InlineAlert'
import {
  DEFENCE_LINE_SLOTS,
  MAX_TEAMS_PER_SIDE,
  defenceLine,
  moveInLine,
  type PersonalTeam
} from '@/app/lib/war/personal-teams'
import HeroCard from './HeroCard'
import TeamFormDialog from './TeamFormDialog'
import { usePersonalTeams } from './hooks/usePersonalTeams'
import type { TeamPayload, WarSide } from './types'

interface MyTeamsPanelProps {
  catalog: HeroCatalog | undefined
  getHeroById: (unitId: string) => RosterHero | undefined
  rosterStatus: 'loading' | 'error' | 'ready'
}

const iconButton =
  'inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-md border border-(--card-border) text-primary-wh40k hover:inset-ring-1 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-(--primary) disabled:pointer-events-none disabled:opacity-40 sm:h-8 sm:w-8 sm:pointer-coarse:h-11 sm:pointer-coarse:w-11'

const textButton =
  'inline-flex min-h-11 items-center justify-center gap-1.5 rounded-md border border-(--card-border) px-3 text-xs font-medium text-primary-wh40k hover:inset-ring-1 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-(--primary) disabled:pointer-events-none disabled:opacity-40 sm:min-h-8 sm:pointer-coarse:min-h-11'

/** A member's own teams and the defence line built from their defence teams. */
export default function MyTeamsPanel({
  catalog,
  getHeroById,
  rosterStatus
}: MyTeamsPanelProps) {
  const { teams, isLoading, error, refetch, save, remove, setLine } =
    usePersonalTeams()
  const [side, setSide] = useState<WarSide>('offense')
  const [editing, setEditing] = useState<PersonalTeam | null>(null)
  const [creating, setCreating] = useState(false)
  const [pendingDelete, setPendingDelete] = useState<PersonalTeam | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)
  const [lastOrder, setLastOrder] = useState<string[] | null>(null)
  const lineHeading = useRef<HTMLHeadingElement>(null)
  const teamsHeading = useRef<HTMLHeadingElement>(null)
  const [pendingFocus, setPendingFocus] = useState<string | null>(null)
  const lineRoot = useRef<HTMLDivElement>(null)

  const line = defenceLine(teams)
  const lineIds = line.map((team) => team.id)
  const defenceTeams = teams.filter((team) => team.side === 'defense')
  const offered = defenceTeams.filter((team) => team.linePosition === null)
  const shown = teams.filter((team) => team.side === side)
  const counts = {
    offense: teams.filter((team) => team.side === 'offense').length,
    defense: defenceTeams.length
  }
  const nameOf = (unitId: string) =>
    catalog?.getById(unitId)?.displayName ?? unitId

  // Keep keyboard focus on the control the member just used, even though the
  // row it belongs to has moved or gone.
  useEffect(() => {
    if (!pendingFocus || setLine.isPending) return
    const find = (key: string) =>
      lineRoot.current?.querySelector<HTMLElement>(
        `[data-focus="${key}"]:not(:disabled)`
      ) ?? null
    // At either end of the line the pressed arrow is disabled; use the other.
    const opposite = pendingFocus.endsWith(':up')
      ? pendingFocus.replace(/:up$/, ':down')
      : pendingFocus.replace(/:down$/, ':up')
    const target =
      find(pendingFocus) ?? find(opposite) ?? lineHeading.current ?? null
    target?.focus()
    setPendingFocus(null)
  }, [pendingFocus, teams, setLine.isPending])

  async function applyLine(ids: string[], focus: string) {
    setActionError(null)
    setLastOrder(ids)
    setPendingFocus(focus)
    try {
      await setLine.mutateAsync(ids)
    } catch (failure) {
      setActionError(
        failure instanceof Error
          ? failure.message
          : 'Failed to save your defence line'
      )
    }
  }

  function move(id: string, delta: -1 | 1) {
    void applyLine(
      moveInLine(lineIds, id, delta),
      `${id}:${delta < 0 ? 'up' : 'down'}`
    )
  }

  function addToLine(id: string) {
    void applyLine([...lineIds, id], 'line:heading')
  }

  function removeFromLine(id: string) {
    void applyLine(
      lineIds.filter((value) => value !== id),
      'line:heading'
    )
  }

  async function saveTeam(payload: TeamPayload) {
    const { use_against: _unused, ...rest } = payload
    void _unused
    await save.mutateAsync({ id: editing?.id, ...rest })
    if (!editing) setSide(payload.side)
  }

  async function confirmDelete() {
    if (!pendingDelete) return
    setActionError(null)
    try {
      await remove.mutateAsync(pendingDelete.id)
      setPendingDelete(null)
      teamsHeading.current?.focus()
    } catch (failure) {
      setPendingDelete(null)
      setActionError(
        failure instanceof Error ? failure.message : 'Failed to delete team'
      )
    }
  }

  if (isLoading) {
    return (
      <Panel>
        <div className="flex justify-center py-12">
          <Spinner label="Loading your teams" />
        </div>
      </Panel>
    )
  }

  if (error) {
    return (
      <Panel>
        <EmptyState
          title="Your teams could not be loaded"
          action={
            <Button variant="outline" onClick={() => void refetch()}>
              <RefreshCw className="mr-2 h-4 w-4" aria-hidden="true" />
              Retry
            </Button>
          }
        >
          {error instanceof Error ? error.message : 'Unknown error'}
        </EmptyState>
      </Panel>
    )
  }

  const lineFull = line.length >= DEFENCE_LINE_SLOTS

  return (
    <div className="space-y-4">
      {actionError ? (
        <InlineAlert
          tone="danger"
          role="alert"
          title="That change was not saved"
          action={
            lastOrder ? (
              <Button
                size="sm"
                variant="outline"
                className="min-h-11 sm:min-h-8"
                onClick={() => void applyLine(lastOrder, 'line:heading')}
              >
                Try again
              </Button>
            ) : undefined
          }
        >
          {actionError}
        </InlineAlert>
      ) : null}

      <Panel
        title="Defence line"
        headingLevel={2}
        meta={`${line.length} of ${DEFENCE_LINE_SLOTS} placed · only you see this`}
        actions={
          setLine.isPending ? (
            <span
              role="status"
              className="text-micro text-secondary-wh40k sm:text-xs"
            >
              Saving...
            </span>
          ) : null
        }
      >
        <div ref={lineRoot} className="space-y-3">
          <h3
            ref={lineHeading}
            tabIndex={-1}
            className="sr-only"
            id="my-line-heading"
          >
            Defence line order
          </h3>
          {line.length === 0 ? (
            <p className="rounded-md border border-dashed border-(--card-border) px-3 py-4 text-center text-xs text-secondary-wh40k">
              {defenceTeams.length === 0
                ? 'Save a defence team below, then place it on your line.'
                : 'Nothing is placed yet. Add a defence team to start your line.'}
            </p>
          ) : (
            <ol aria-labelledby="my-line-heading" className="space-y-2">
              {line.map((team, index) => (
                <li
                  key={team.id}
                  className="flex items-center gap-2 rounded-md border border-(--card-border) bg-(--bg-secondary) p-2"
                >
                  <span
                    aria-hidden="true"
                    className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-accent-wh40k text-xs font-bold text-on-accent-wh40k"
                  >
                    {index + 1}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="line-clamp-2 break-words text-sm font-semibold text-primary-wh40k">
                      <span className="sr-only">Position {index + 1}: </span>
                      {team.name}
                    </div>
                    <div className="line-clamp-2 break-words text-micro text-secondary-wh40k sm:text-xs">
                      {team.heroes
                        .map((hero) => nameOf(hero.unitId))
                        .join(', ')}
                    </div>
                  </div>
                  <button
                    type="button"
                    className={iconButton}
                    data-focus={`${team.id}:up`}
                    aria-label={`Move ${team.name} up`}
                    disabled={index === 0 || setLine.isPending}
                    onClick={() => move(team.id, -1)}
                  >
                    <ArrowUp className="h-4 w-4" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    className={iconButton}
                    data-focus={`${team.id}:down`}
                    aria-label={`Move ${team.name} down`}
                    disabled={index === line.length - 1 || setLine.isPending}
                    onClick={() => move(team.id, 1)}
                  >
                    <ArrowDown className="h-4 w-4" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    className={iconButton}
                    aria-label={`Remove ${team.name} from the line`}
                    disabled={setLine.isPending}
                    onClick={() => removeFromLine(team.id)}
                  >
                    <X className="h-4 w-4" aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ol>
          )}

          {offered.length > 0 ? (
            <div>
              <div className="mb-1.5 text-micro font-semibold uppercase tracking-wider text-secondary-wh40k">
                {lineFull ? 'Line is full' : 'Add to line'}
              </div>
              <div className="flex flex-wrap gap-2">
                {offered.map((team) => (
                  <button
                    key={team.id}
                    type="button"
                    className={`${textButton} max-w-full`}
                    disabled={lineFull || setLine.isPending}
                    onClick={() => addToLine(team.id)}
                  >
                    <Plus className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span className="truncate">{team.name}</span>
                  </button>
                ))}
              </div>
            </div>
          ) : null}
        </div>
      </Panel>

      <Panel
        title="My teams"
        headingLevel={2}
        meta="Saved for you alone; guild members cannot see them"
        actions={
          <Button
            size="sm"
            className="min-h-11 sm:min-h-8"
            onClick={() => setCreating(true)}
            disabled={counts[side] >= MAX_TEAMS_PER_SIDE}
          >
            <Plus className="mr-1.5 h-4 w-4" aria-hidden="true" />
            New team
          </Button>
        }
      >
        <div className="space-y-3">
          <h3 ref={teamsHeading} tabIndex={-1} className="sr-only">
            {side === 'offense' ? 'Offense teams' : 'Defence teams'}
          </h3>
          <SegmentedToggle
            label="Team side"
            value={side}
            onChange={setSide}
            options={[
              { value: 'offense', label: `Offense (${counts.offense})` },
              { value: 'defense', label: `Defence (${counts.defense})` }
            ]}
          />
          {counts[side] >= MAX_TEAMS_PER_SIDE ? (
            <p className="text-xs text-secondary-wh40k">
              You have reached the limit of {MAX_TEAMS_PER_SIDE} teams on this
              side. Delete one to add another.
            </p>
          ) : null}

          {shown.length === 0 ? (
            <EmptyState size="sm" title="No teams yet">
              {side === 'offense'
                ? 'Save the attack teams you rely on, with the heroes and role for each.'
                : 'Save your defence teams, then place up to five on your line.'}
            </EmptyState>
          ) : (
            <ul className="space-y-3">
              {shown.map((team) => (
                <li
                  key={team.id}
                  className="space-y-2 rounded-md border border-(--card-border) bg-(--bg-secondary) p-3"
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <h4 className="min-w-0 flex-1 truncate text-sm font-semibold text-primary-wh40k">
                      {team.name}
                    </h4>
                    {team.priority !== null ? (
                      <Chip tone="neutral" icon={null}>
                        Priority {team.priority}
                      </Chip>
                    ) : null}
                    {team.linePosition !== null ? (
                      <Chip tone="accent" icon={null}>
                        Line {team.linePosition}
                      </Chip>
                    ) : null}
                    <button
                      type="button"
                      className={iconButton}
                      aria-label={`Edit ${team.name}`}
                      onClick={() => setEditing(team)}
                    >
                      <Pencil className="h-4 w-4" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      className={iconButton}
                      aria-label={`Delete ${team.name}`}
                      onClick={() => setPendingDelete(team)}
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                  <div className="flex flex-wrap items-start gap-1.5">
                    {team.heroes.map((hero) => (
                      <HeroCard
                        key={hero.unitId}
                        unitId={hero.unitId}
                        role={hero.role}
                        catalog={catalog}
                        rosterHero={getHeroById(hero.unitId)}
                        rosterStatus={rosterStatus}
                      />
                    ))}
                  </div>
                  {team.notes ? (
                    <p className="text-xs text-secondary-wh40k">{team.notes}</p>
                  ) : null}
                </li>
              ))}
            </ul>
          )}
        </div>
      </Panel>

      {creating || editing ? (
        <TeamFormDialog
          key={editing?.id ?? 'new'}
          personal
          team={editing ? { ...editing, use_against: null } : null}
          catalog={catalog}
          onOpenChange={(open) => {
            if (!open) {
              setCreating(false)
              setEditing(null)
            }
          }}
          onSave={saveTeam}
        />
      ) : null}

      <ConfirmDialog
        open={pendingDelete !== null}
        tone="danger"
        title="Delete this team?"
        description={
          pendingDelete
            ? `"${pendingDelete.name}" will be removed${pendingDelete.linePosition !== null ? ' from your defence line too' : ''}.`
            : undefined
        }
        confirmLabel="Delete"
        busy={remove.isPending}
        busyLabel="Deleting..."
        onCancel={() => setPendingDelete(null)}
        onConfirm={() => void confirmDelete()}
      />
    </div>
  )
}

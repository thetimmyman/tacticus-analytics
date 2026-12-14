'use client'
import { useEffect, useId, useRef, useState } from 'react'
import { ArrowDown, LockKeyhole, Plus } from 'lucide-react'
import {
  Button,
  Chip,
  EmptyState,
  Panel,
  SegmentedToggle,
  Skeleton
} from '@tacticus/ui-kit'
import { ConfirmDialog } from '@/app/components/ui/ConfirmDialog'
import {
  DEFENCE_LINE_SLOTS,
  MAX_TEAMS_PER_SIDE,
  defenceLine,
  type PersonalTeam
} from '@/app/lib/war/personal-teams'
import { Formation, TeamActions, type TeamRoster } from './TeamDisplay'
import { DefenseLine } from './DefenseLine'
import TeamFormDialog from './TeamFormDialog'
import { usePersonalTeams } from './hooks/usePersonalTeams'
import { matchesTeam } from './team-status'
import type { TeamPayload, WarSide } from './types'

export default function MyTeamsPanel(
  info: TeamRoster & { retryCatalog?: () => void }
) {
  const { teams, isLoading, error, refetch, save, remove, setLine } =
    usePersonalTeams()
  const [side, setSide] = useState<WarSide>('offense')
  const [editing, edit] = useState<PersonalTeam | null>()
  const [pendingDelete, requestDelete] = useState<PersonalTeam>()
  const [deleteError, fail] = useState('')
  const [text, search] = useState('')
  const [notice, notify] = useState('')
  const status = useRef<HTMLParagraphElement>(null)
  const libraryId = useId()
  const lineId = useId()
  const counts = {
    offense: teams.filter((t) => t.side === 'offense').length,
    defense: teams.filter((t) => t.side === 'defense').length
  }
  const full = counts[side] >= MAX_TEAMS_PER_SIDE
  const busy = save.isPending || remove.isPending || setLine.isPending
  const displayed = teams.filter(
    (t) => t.side === side && matchesTeam(t, text, info.catalog)
  )

  useEffect(() => {
    if (
      notice &&
      editing === undefined &&
      !pendingDelete &&
      document.activeElement === document.body
    )
      status.current?.focus()
  }, [notice, editing, pendingDelete])

  async function saveTeam(payload: TeamPayload) {
    const { side: next, name, priority, notes, heroes } = payload
    const fields = { name, priority, notes, heroes }
    await save.mutateAsync(
      editing ? { id: editing.id, ...fields } : { side: next, ...fields }
    )
    if (!editing || (text && !matchesTeam(payload, text, info.catalog)))
      search('')
    setSide(next)
    notify('Saved ' + name + '.')
  }

  async function confirmDelete() {
    if (!pendingDelete || busy) return
    fail('')
    try {
      await remove.mutateAsync(pendingDelete.id)
      requestDelete(undefined)
      notify('Deleted ' + pendingDelete.name + '.')
    } catch (reason) {
      fail(
        reason instanceof Error ? reason.message : 'Could not delete the team.'
      )
    }
  }

  if (isLoading)
    return (
      <Panel>
        <p role="status" className="mb-2 text-sm">
          Loading your teams…
        </p>
        <Skeleton className="h-36 rounded-lg" />
      </Panel>
    )
  if (error)
    return (
      <Panel>
        <div role="alert">
          <EmptyState
            title="Your teams could not be loaded"
            action={
              <Button
                variant="outline"
                type="button"
                className="min-h-11 text-sm"
                onClick={() => void refetch()}
              >
                Retry
              </Button>
            }
          >
            Your personal teams and defense line are unavailable.
          </EmptyState>
        </div>
      </Panel>
    )

  const actions = {
    ...info,
    canEdit: true,
    disabled: busy,
    onEdit: (team: PersonalTeam) => {
      notify('')
      edit(team)
    },
    onDelete: (team: PersonalTeam) => {
      notify('')
      fail('')
      requestDelete(team)
    }
  }
  return (
    <div className="@container/teams min-w-0">
      <div className="grid min-w-0 items-start gap-(--kit-gap) @min-[52rem]/teams:grid-cols-[minmax(0,1.4fr)_minmax(21rem,1fr)]">
        <div
          id={libraryId}
          tabIndex={-1}
          className="min-w-0 scroll-mt-20 space-y-2 rounded-xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--primary)"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold">My teams</h2>
              <p className="inline-flex items-center gap-1 text-xs text-secondary-wh40k">
                <LockKeyhole className="size-3" aria-hidden />
                Only you can see these teams
              </p>
            </div>
            <Button
              type="button"
              className="min-h-11 gap-1 px-3 text-sm"
              disabled={full || busy}
              onClick={() => {
                notify('')
                edit(null)
              }}
            >
              <Plus aria-hidden className="size-4" />
              New team
            </Button>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-1">
            <SegmentedToggle<WarSide>
              label="Team side"
              value={side}
              onChange={(s) => {
                setSide(s)
                notify('')
              }}
              className="flex-1 sm:flex-none [&_button]:min-h-11 [&_button]:px-1.5 sm:[&_button]:px-3 sm:[&_button]:text-sm"
              options={[
                { value: 'offense', label: 'Offense (' + counts.offense + ')' },
                { value: 'defense', label: 'Defense (' + counts.defense + ')' }
              ]}
            />
            <a
              href={'#' + lineId}
              className="inline-flex min-h-11 shrink-0 items-center gap-1 rounded-md px-1 text-xs font-semibold tabular-nums hover:underline @min-[52rem]/teams:hidden"
            >
              Line {defenceLine(teams).length}/{DEFENCE_LINE_SLOTS}{' '}
              <ArrowDown className="size-4" aria-hidden />
            </a>
          </div>
          {(Math.max(counts.offense, counts.defense) > 3 || text) && (
            <div className="flex min-w-0 items-center gap-1">
              <input
                aria-label="Search my teams"
                placeholder="Team, hero or notes"
                value={text}
                type="search"
                onChange={(e) => search(e.target.value)}
                className="min-h-11 min-w-0 flex-1 rounded-lg border border-(--card-border) bg-(--input-bg) px-2 text-base sm:text-sm"
              />
              {text && (
                <Button
                  type="button"
                  variant="ghost"
                  className="min-h-11 text-sm"
                  onClick={() => search('')}
                >
                  Reset
                </Button>
              )}
            </div>
          )}
          {notice && (
            <p
              role="status"
              ref={status}
              tabIndex={-1}
              className="scroll-mt-20 rounded-md text-sm font-medium wrap-anywhere"
            >
              {notice}
            </p>
          )}
          {full && (
            <p className="text-sm text-secondary-wh40k">
              You have all {MAX_TEAMS_PER_SIDE} teams on this side. Delete one
              to add another.
            </p>
          )}
          {!counts[side] ? (
            <Panel>
              <EmptyState size="sm" title="No teams yet">
                {side === 'offense'
                  ? 'Save an attack team with your preferred heroes and roles.'
                  : 'Save your defense teams, then place up to five on your line.'}
              </EmptyState>
            </Panel>
          ) : (
            <>
              {text && (
                <p role="status" className="text-sm text-secondary-wh40k">
                  {displayed.length
                    ? displayed.length + ' of ' + counts[side] + ' teams'
                    : 'No matching teams. Reset your search or try the other side.'}
                </p>
              )}
              <ul aria-label="Personal teams" className="space-y-2">
                {displayed.map((team) => (
                  <li
                    key={team.id}
                    className="space-y-1.5 rounded-xl border border-(--card-border) bg-(--card-bg) px-(--kit-pad) pt-1.5 pb-(--kit-pad)"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-x-1">
                      <h3 className="min-w-0 flex-1 basis-28 text-base font-semibold wrap-anywhere">
                        {team.name}
                      </h3>
                      <TeamActions team={team} info={actions} />
                    </div>
                    <div className="flex flex-wrap items-center gap-1 empty:hidden">
                      {team.linePosition !== null && (
                        <Chip tone="accent" icon={null}>
                          Line {team.linePosition}
                        </Chip>
                      )}
                      {team.priority !== null && (
                        <span className="text-xs tabular-nums text-secondary-wh40k">
                          Priority {team.priority}
                        </span>
                      )}
                    </div>
                    <Formation team={team} info={info} />
                    {team.notes && (
                      <p className="whitespace-pre-wrap text-sm text-secondary-wh40k wrap-anywhere">
                        {team.notes}
                      </p>
                    )}
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
        <DefenseLine
          teams={teams}
          setLine={setLine}
          catalog={info.catalog}
          libraryId={libraryId}
          lineId={lineId}
          disabled={save.isPending || remove.isPending}
        />
      </div>
      {editing !== undefined && (
        <TeamFormDialog
          key={editing?.id ?? 'new'}
          personal
          counts={counts}
          retryCatalog={info.retryCatalog}
          initialSide={side}
          team={editing ? { ...editing, use_against: null } : null}
          catalog={info.catalog}
          onOpenChange={(open) => {
            if (!open) edit(undefined)
          }}
          onSave={saveTeam}
        />
      )}
      <ConfirmDialog
        open={!!pendingDelete}
        title="Delete this team?"
        tone="danger"
        confirmLabel="Delete"
        busyLabel="Deleting…"
        busy={remove.isPending}
        description={
          pendingDelete
            ? 'Remove “' +
              pendingDelete.name +
              '” from My teams' +
              (pendingDelete.linePosition !== null
                ? ' and your defense line'
                : '') +
              '? This cannot be undone.'
            : undefined
        }
        onCancel={() => requestDelete(undefined)}
        onConfirm={confirmDelete}
      >
        {deleteError && (
          <p role="alert" className="text-sm wrap-anywhere">
            {deleteError}
          </p>
        )}
      </ConfirmDialog>
    </div>
  )
}

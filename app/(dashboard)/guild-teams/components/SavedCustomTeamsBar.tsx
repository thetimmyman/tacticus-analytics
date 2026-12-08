'use client'

import { useState } from 'react'
import { Save, Trash2 } from 'lucide-react'
import { Button, Spinner } from '@tacticus/ui-kit'
import { ConfirmDialog } from '@/app/components/ui/ConfirmDialog'
import { InlineAlert } from '@/app/components/ui/InlineAlert'
import type { RaidTeamHero } from '@/app/lib/constants/guild-raid-teams'
import {
  MAX_SAVED_NAME_LENGTH,
  MAX_SAVED_TEAMS,
  type SavedTeam
} from '@/app/lib/guild-teams/saved-teams'
import { useSavedCustomTeams } from '../hooks/useSavedCustomTeams'

interface SavedCustomTeamsBarProps {
  /** The line-up currently in the builder. */
  customHeroes: RaidTeamHero[]
  /** Replaces the builder's line-up with a saved one. */
  onLoad: (heroes: RaidTeamHero[]) => void
  /** The hero catalog; a saved hero missing from it is dropped on load. */
  heroMappings: Record<string, { display_name: string | null }>
}

const iconButton =
  'inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-md border border-(--card-border) text-primary-wh40k hover:inset-ring-1 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-(--primary) disabled:pointer-events-none disabled:opacity-40 sm:h-8 sm:w-8 sm:pointer-coarse:h-11 sm:pointer-coarse:w-11'

/** A member's own saved custom line-ups: save the builder's, reload or delete. */
export function SavedCustomTeamsBar({
  customHeroes,
  onLoad,
  heroMappings
}: SavedCustomTeamsBarProps) {
  const { teams, isLoading, error, save, remove } = useSavedCustomTeams()
  const [name, setName] = useState('')
  const [actionError, setActionError] = useState<string | null>(null)
  const [pendingDelete, setPendingDelete] = useState<SavedTeam | null>(null)

  const trimmed = name.trim()
  const existing = teams.find(
    (team) => team.name.toLowerCase() === trimmed.toLowerCase()
  )
  const atLimit = !existing && teams.length >= MAX_SAVED_TEAMS
  const canSave = trimmed.length > 0 && customHeroes.length > 0 && !atLimit

  async function saveCurrent() {
    if (!canSave) return
    setActionError(null)
    try {
      await save.mutateAsync({
        id: existing?.id,
        name: trimmed,
        heroes: customHeroes.map(({ unitId, tier }) => ({ unitId, tier }))
      })
    } catch (failure) {
      setActionError(
        failure instanceof Error ? failure.message : 'Failed to save team'
      )
    }
  }

  function load(team: SavedTeam) {
    setActionError(null)
    setName(team.name)
    onLoad(
      team.heroes.flatMap((hero) => {
        const mapping = heroMappings[hero.unitId]
        // A hero no longer in the catalog cannot be shown, so it is skipped.
        return mapping
          ? [
              {
                unitId: hero.unitId,
                displayName: mapping.display_name ?? hero.unitId,
                tier: hero.tier
              }
            ]
          : []
      })
    )
  }

  async function confirmDelete() {
    if (!pendingDelete) return
    setActionError(null)
    try {
      await remove.mutateAsync(pendingDelete.id)
    } catch (failure) {
      setActionError(
        failure instanceof Error ? failure.message : 'Failed to delete team'
      )
    } finally {
      setPendingDelete(null)
    }
  }

  return (
    <section
      aria-labelledby="saved-custom-teams-heading"
      className="bg-card/40 rounded-lg p-3 space-y-2"
    >
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <h2
          id="saved-custom-teams-heading"
          className="text-xs text-secondary-wh40k uppercase tracking-wider"
        >
          Saved teams
        </h2>
        <span className="text-micro text-secondary-wh40k sm:text-xs">
          {teams.length} of {MAX_SAVED_TEAMS} · only you see these
        </span>
      </div>

      <form
        className="flex flex-wrap items-center gap-2"
        onSubmit={(event) => {
          event.preventDefault()
          void saveCurrent()
        }}
      >
        <input
          type="text"
          value={name}
          maxLength={MAX_SAVED_NAME_LENGTH}
          onChange={(event) => setName(event.target.value)}
          aria-label="Saved team name"
          placeholder="Name this line-up"
          className="min-h-11 min-w-0 flex-1 rounded-md border border-(--card-border) bg-(--bg-secondary) px-3 text-sm text-primary-wh40k placeholder:text-secondary-wh40k focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-(--primary) sm:min-h-8 sm:pointer-coarse:min-h-11"
        />
        <Button
          type="submit"
          size="sm"
          className="min-h-11 sm:min-h-8"
          disabled={!canSave || save.isPending}
        >
          <Save className="mr-1.5 h-4 w-4" aria-hidden="true" />
          {save.isPending ? 'Saving...' : existing ? 'Update' : 'Save'}
        </Button>
      </form>
      {customHeroes.length === 0 && trimmed ? (
        <p className="text-micro text-secondary-wh40k sm:text-xs">
          Add at least one hero below to save this line-up.
        </p>
      ) : null}
      {atLimit ? (
        <p className="text-micro text-secondary-wh40k sm:text-xs">
          You have reached the limit of {MAX_SAVED_TEAMS} saved teams. Delete
          one to save another.
        </p>
      ) : null}

      {actionError ? (
        <InlineAlert
          tone="danger"
          role="alert"
          title="That change was not saved"
        >
          {actionError}
        </InlineAlert>
      ) : null}

      {isLoading ? (
        <Spinner label="Loading saved teams" />
      ) : error ? (
        <p role="alert" className="text-xs text-secondary-wh40k">
          Saved teams could not be loaded.
        </p>
      ) : teams.length === 0 ? (
        <p className="text-xs text-secondary-wh40k">
          Nothing saved yet. Build a line-up, name it and save it to reuse it.
        </p>
      ) : (
        <ul aria-label="Saved teams" className="flex flex-wrap gap-2">
          {teams.map((team) => (
            <li key={team.id} className="flex max-w-full items-center gap-1">
              <button
                type="button"
                onClick={() => load(team)}
                aria-label={`Load ${team.name}`}
                className="inline-flex min-h-11 max-w-full items-center gap-1.5 rounded-md border border-(--card-border) bg-(--bg-secondary) px-3 text-xs font-medium text-primary-wh40k hover:inset-ring-1 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-(--primary) sm:min-h-8 sm:pointer-coarse:min-h-11"
              >
                <span className="truncate">{team.name}</span>
                <span className="shrink-0 text-secondary-wh40k">
                  {team.heroes.length}
                </span>
              </button>
              <button
                type="button"
                className={iconButton}
                aria-label={`Delete ${team.name}`}
                onClick={() => setPendingDelete(team)}
              >
                <Trash2 className="h-4 w-4" aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      )}

      <ConfirmDialog
        open={pendingDelete !== null}
        tone="danger"
        title="Delete this saved team?"
        description={
          pendingDelete ? `"${pendingDelete.name}" will be removed.` : undefined
        }
        confirmLabel="Delete"
        busy={remove.isPending}
        busyLabel="Deleting..."
        onCancel={() => setPendingDelete(null)}
        onConfirm={() => void confirmDelete()}
      />
    </section>
  )
}

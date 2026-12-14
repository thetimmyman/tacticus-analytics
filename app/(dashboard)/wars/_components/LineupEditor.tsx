'use client'

import { useId, useMemo, useRef, useState } from 'react'
import { Button, SegmentedToggle, Skeleton } from '@tacticus/ui-kit'
import { Cog, Plus, Trash2, X } from 'lucide-react'
import { ModalShell } from '@/app/components/ui/ModalShell'
import {
  usePlayerRoster,
  type HeroMapping,
  type WarLineup
} from '../_hooks/useWarLineups'
import { useWarDraftWarning } from '../_hooks/useWarDraftWarning'
import { LineupPortrait } from './LineupPortrait'
import { HeroChoices, MachineChoices } from './LineupPicker'
import {
  lineupChoices,
  lookupChoice,
  pickHero,
  fieldLabel,
  type LineupType
} from './lineup-editor-model'
import {
  saveTeam,
  removeTeam,
  LineupChanged,
  type TeamOwner,
  type TeamValues
} from './lineup-storage'

type Props = {
  owner: TeamOwner
  side: LineupType
  slot: number
  team?: WarLineup
  catalog: HeroMapping[]
  loading: boolean
  close: () => void
  saved: (team: WarLineup | null) => Promise<void>
  reload: () => Promise<void>
}
const panes = [
  { value: 'heroes', label: 'Heroes' },
  { value: 'machine', label: 'Machine of War' },
  { value: 'notes', label: 'Notes' }
] as const
type Pane = (typeof panes)[number]['value']
type Decision = 'discard' | 'delete' | 'reload'
const actions = {
  discard: {
    title: 'Discard changes?',
    confirm: 'Discard changes',
    description: 'Your edits to this lineup will be lost.'
  },
  delete: {
    title: 'Delete lineup?',
    confirm: 'Delete lineup',
    description: 'This removes your saved lineup and its notes.'
  },
  reload: {
    title: 'Reload lineups?',
    confirm: 'Discard and reload',
    description: 'Your edits will be lost and the latest teams will be loaded.'
  }
}

export default function LineupEditor({
  owner,
  side,
  slot,
  team,
  catalog,
  loading,
  close,
  saved,
  reload
}: Props) {
  const id = useId()
  const roster = usePlayerRoster()
  const source = useMemo(
    () => lineupChoices(catalog, roster.data),
    [catalog, roster.data]
  )
  const label = fieldLabel(side, slot)
  const start: TeamValues = {
    lineup_name: team?.lineup_name ?? label,
    heroes: team?.heroes ?? [],
    machine_of_war: team?.machine_of_war ?? null,
    notes: team?.notes ?? null
  }
  const [values, set] = useState(start)
  const [pane, show] = useState<Pane>('heroes')
  const [decision, ask] = useState<Decision>()
  const [error, report] = useState<'save' | 'delete' | 'changed' | 'reload'>()
  const [busy, wait] = useState(false)
  const lock = useRef(false)
  const name = values.lineup_name.trim() || label
  const dirty = JSON.stringify(start) !== JSON.stringify(values)
  const conflict = error === 'changed' || error === 'reload'
  const chosen = values.heroes.map((hero) => lookupChoice(source, hero))
  const unique = new Set(chosen.map((h) => h.id)).size === chosen.length
  const selected = values.machine_of_war
    ? lookupChoice(source, values.machine_of_war)
    : undefined
  useWarDraftWarning(dirty)
  function change(patch: Partial<TeamValues>) {
    if (lock.current) return
    if (!conflict) report(undefined)
    set((prev) => ({ ...prev, ...patch }))
  }
  function toggle(hero: string) {
    change({ heroes: pickHero(values.heroes, hero, source) })
  }
  function cancel() {
    if (lock.current) return
    if (dirty) ask('discard')
    else close()
  }
  async function commit(action: 'save' | Decision) {
    if (lock.current) return
    if (action === 'discard') {
      close()
      return
    }
    if (action === 'delete' && !team) return
    if (action === 'save' && (!dirty || !unique || conflict)) return
    lock.current = true
    wait(true)
    try {
      if (action === 'reload') await reload()
      else if (action === 'delete' && team) {
        await removeTeam(owner, team)
        await saved(null)
      } else {
        const result = await saveTeam(
          owner,
          side,
          slot,
          { ...values, lineup_name: name },
          team
        )
        await saved(result)
      }
    } catch (reason) {
      report(reason instanceof LineupChanged ? 'changed' : action)
      ask(undefined)
    } finally {
      lock.current = false
      wait(false)
    }
  }
  return (
    <>
      <ModalShell
        titleId={id + 'title'}
        size="lg"
        onClose={cancel}
        closeLabel="Close lineup editor"
        showCloseButton={!busy}
        contentClassName="flex h-[min(54rem,calc(100dvh_-_2rem))] flex-col gap-2 space-y-0! p-2! sm:gap-3 sm:p-4!"
      >
        <h2 id={id + 'title'} className="px-1 pt-1 text-lg font-bold sm:pt-0">
          {team ? 'Edit ' : 'New '}
          {label}
        </h2>
        <input
          type="text"
          aria-label="Lineup name"
          value={values.lineup_name}
          placeholder={label}
          disabled={busy}
          onChange={(e) => change({ lineup_name: e.target.value })}
          className="min-h-11 w-full shrink-0 rounded-lg border border-(--card-border) bg-(--input-bg) px-2 text-base font-medium"
        />
        <div
          className="mx-auto grid w-full max-w-[30rem] shrink-0 grid-cols-6 gap-0.5 min-[23rem]:gap-1.5 sm:gap-2"
          role="group"
          aria-label="Selected team"
        >
          {Array.from({ length: 6 }, (_, i) => {
            const machine = i === 5
            const item = machine ? selected : chosen[i]
            const prompt = machine
              ? 'Choose a machine'
              : 'Choose hero ' + (i + 1)
            return (
              <button
                key={i}
                type="button"
                disabled={busy}
                aria-label={item ? 'Remove ' + item.name : prompt}
                title={item ? 'Remove ' + item.name : prompt}
                onClick={() => {
                  if (!item) show(machine ? 'machine' : 'heroes')
                  else if (machine) change({ machine_of_war: null })
                  else toggle(item.id)
                }}
                className={
                  'relative flex aspect-[190/247] min-h-11 items-center justify-center rounded-md text-sm hover:ring-2 hover:ring-(--accent) ' +
                  (item
                    ? ''
                    : 'border border-dashed border-(--card-border) text-secondary-wh40k')
                }
              >
                {item ? (
                  <>
                    <LineupPortrait unit={item} />
                    <span
                      aria-hidden
                      className="absolute top-0 right-0 grid size-5 place-items-center rounded-full border border-(--card-border) bg-(--dropdown-bg-solid)"
                    >
                      <X className="size-3.5" />
                    </span>
                  </>
                ) : machine ? (
                  <Cog className="size-5" aria-hidden />
                ) : (
                  <Plus className="size-4" aria-hidden />
                )}
              </button>
            )
          })}
        </div>
        <p
          role="status"
          className="text-center text-xs wrap-anywhere text-secondary-wh40k"
        >
          {chosen.length} of 5 heroes · {selected?.name ?? 'No machine'}
        </p>
        <SegmentedToggle<Pane>
          semantics="tab"
          label="Edit lineup"
          value={pane}
          idPrefix={id}
          className="w-full shrink-0 [&_button]:min-h-11 [&_button]:px-1 sm:[&_button]:text-sm"
          onChange={show}
          options={panes.map((tab) => ({
            ...tab,
            controls: id + '-pane-' + tab.value
          }))}
        />
        {panes.map((tab) => (
          <div
            key={tab.value}
            role="tabpanel"
            id={id + '-pane-' + tab.value}
            aria-labelledby={id + '-' + tab.value}
            hidden={pane !== tab.value}
            className="min-h-44 flex-auto overflow-auto overscroll-contain px-1 py-0.5 sm:min-h-52"
          >
            {tab.value === 'notes' ? (
              <label className="block text-sm font-medium">
                Lineup notes
                <textarea
                  value={values.notes ?? ''}
                  onChange={(e) => change({ notes: e.target.value || null })}
                  disabled={busy}
                  placeholder={
                    side === 'defensive'
                      ? 'Which zones suit this team?'
                      : 'What does this team counter?'
                  }
                  className="mt-2 block min-h-32 w-full rounded-lg border border-(--card-border) bg-(--input-bg) p-2 text-base font-normal sm:text-sm"
                />
              </label>
            ) : loading || (tab.value === 'heroes' && roster.isLoading) ? (
              <div role="status">
                <span className="sr-only">Loading choices…</span>
                <Skeleton className="h-40 rounded-lg" />
              </div>
            ) : tab.value === 'heroes' ? (
              <HeroChoices
                source={source}
                selected={values.heroes}
                roster={!!roster.data.length}
                disabled={busy}
                pick={toggle}
                retry={roster.error ? () => void roster.refetch() : undefined}
                needsKey={!!roster.error?.message?.includes('API key')}
              />
            ) : (
              <MachineChoices
                source={source}
                selected={values.machine_of_war}
                disabled={busy}
                pick={(machine_of_war) => change({ machine_of_war })}
              />
            )}
          </div>
        ))}
        {(error || !unique) && (
          <p role="alert" className="text-sm">
            {error === 'changed'
              ? 'This lineup changed elsewhere. Reload the latest teams before editing again.'
              : error === 'reload'
                ? 'Couldn’t reload. Your edits are intact.'
                : error === 'delete'
                  ? 'Couldn’t delete the lineup. Try again.'
                  : error === 'save'
                    ? 'Couldn’t confirm the save. Your edits are intact. Try again.'
                    : 'This lineup includes the same hero twice. Remove duplicates before saving.'}
          </p>
        )}
        <div className="flex shrink-0 flex-wrap items-center justify-end gap-2 border-t border-(--card-border) pt-2">
          {team && !conflict && (
            <Button
              type="button"
              variant="danger"
              className="mr-auto min-h-11 min-w-11 gap-2 px-2 text-sm"
              aria-label="Delete lineup"
              onClick={() => ask('delete')}
              disabled={busy}
            >
              <Trash2 className="size-4" aria-hidden />
              <span className="hidden sm:inline">Delete</span>
            </Button>
          )}
          <Button
            type="button"
            variant="outline"
            className="min-h-11 px-3 text-sm"
            disabled={busy}
            onClick={cancel}
          >
            Cancel
          </Button>
          {conflict ? (
            <Button
              type="button"
              className="min-h-11 px-3 text-sm"
              disabled={busy}
              onClick={() => ask('reload')}
            >
              Reload lineups
            </Button>
          ) : (
            <Button
              type="button"
              className="min-h-11 px-3 text-sm"
              disabled={busy || !dirty || !unique}
              onClick={() => void commit('save')}
            >
              {busy && !decision ? 'Saving…' : 'Save lineup'}
            </Button>
          )}
        </div>
      </ModalShell>
      {decision && (
        <ModalShell
          titleId={id + 'review'}
          size="sm"
          onClose={() => {
            if (!lock.current) ask(undefined)
          }}
          showCloseButton={!busy}
          closeLabel="Back to lineup"
        >
          <h2 id={id + 'review'} className="text-lg font-semibold">
            {actions[decision].title}
          </h2>
          <p className="text-sm wrap-anywhere">
            <strong>{decision === 'delete' ? team?.lineup_name : name}</strong>{' '}
            · {actions[decision].description}
          </p>
          <div className="flex flex-wrap justify-end gap-2">
            <Button
              variant="outline"
              type="button"
              disabled={busy}
              onClick={() => ask(undefined)}
              className="min-h-11 text-sm"
            >
              Keep editing
            </Button>
            <Button
              type="button"
              variant="danger"
              disabled={busy}
              onClick={() => void commit(decision)}
              className="min-h-11 text-sm"
            >
              {busy ? 'Working…' : actions[decision].confirm}
            </Button>
          </div>
        </ModalShell>
      )}
    </>
  )
}

'use client'

import { useEffect, useId, useRef, useState } from 'react'
import { Panel, SegmentedToggle } from '@tacticus/ui-kit'
import { Plus, RotateCcw, Save } from 'lucide-react'
import { ConfirmDialog } from '@/app/components/ui/ConfirmDialog'
import { useHeroCatalog } from '@/app/lib/catalogs'
import type { MetaTeam } from '@/app/hooks/useMetaTeams'
import HeroRequirementCard from '../HeroRequirementCard'
import {
  draftHero,
  heroError,
  missingNames,
  parseTeamComposition,
  requirementPayload,
  scopeFor,
  scopeLabel,
  teamDraft,
  type HeroDraft,
  type TeamDraft,
  type Requirements,
  type RequirementEntry,
  type RaidTeam,
  type Scope
} from './requirements-shared'

type EditorProps = {
  bossId: string
  initial: TeamDraft
  data: Requirements
  metaTeams: MetaTeam[]
  raidTeams: RaidTeam[]
  onDirtyChange: (dirty: boolean) => void
  close: (saved?: RequirementEntry) => void
}
type Action = { kind: 'close' } | { kind: 'change'; value: TeamDraft }

const control =
  'inline-flex min-h-11 min-w-11 items-center justify-center gap-1.5 rounded-lg border border-(--card-border) px-3 text-sm font-semibold text-primary-wh40k hover:bg-(--hover-bg) disabled:cursor-default disabled:opacity-50'
const input =
  'mt-1 block min-h-11 w-full min-w-0 rounded-lg border border-(--card-border) bg-(--bg-secondary) px-2 py-1.5 text-sm font-normal text-primary-wh40k'

export function TeamEditor({
  bossId,
  initial,
  data,
  metaTeams,
  raidTeams,
  onDirtyChange,
  close
}: EditorProps) {
  const { data: catalog } = useHeroCatalog()
  const listId = useId()
  const editor = useRef<HTMLFormElement>(null)
  const [draft, update] = useState(initial)
  const [original, setOriginal] = useState(initial)
  const [open, setOpen] = useState<string | undefined>(draft.heroes[0]?.key)
  const [pending, setPending] = useState<Action | null>(null)
  const [removed, setRemoved] = useState<{
    hero: HeroDraft
    index: number
  } | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const writing = useRef(false)
  const dirty = JSON.stringify(original) !== JSON.stringify(draft)
  const team = metaTeams.find((t) => t.id === draft.teamId)
  const selected = !!draft.teamId || !!draft.source
  const available = raidTeams.filter(
    (row) =>
      row.team_composition &&
      ((row.meta_team_id && row.meta_team_id === draft.teamId) ||
        (!row.meta_team_id && row.meta_team === draft.name))
  )
  const errors = draft.heroes.map((hero) => heroError(hero, draft.heroes))
  const canSave =
    selected &&
    draft.heroes.length > 0 &&
    !errors.some(Boolean) &&
    (!draft.source || dirty)
  const focusStart = () => {
    const form = editor.current
    if (form && !form.closest('[hidden]')) {
      form.focus({ preventScroll: true })
      form.scrollIntoView?.({ block: 'start' })
    }
  }

  useEffect(() => {
    focusStart()
  }, [])
  useEffect(() => {
    onDirtyChange(dirty || saving)
    if (!dirty && !saving) return
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault()
      event.returnValue = true
    }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [dirty, saving, onDirtyChange])

  function apply(action: Action) {
    setPending(null)
    if (action.kind === 'close') {
      close()
      return
    }
    const next = action.value
    setError(null)
    setRemoved(null)
    setOpen(next.heroes[0]?.key)
    update(next)
    setOriginal(next)
  }
  function request(action: Action) {
    if (saving) return
    if (dirty) setPending(action)
    else apply(action)
  }
  function select(id: string | null, scope: Scope) {
    if (id === draft.teamId && scope === draft.scope) return
    const entries =
      scope === 'guild' ? data.guild_requirements : data.requirements
    const source = entries.find(
      (entry) =>
        scopeFor(entry) === scope &&
        entry.meta_team_id === id &&
        (!!id || !!draft.source)
    )
    request({
      kind: 'change',
      value: teamDraft(
        scope,
        metaTeams.find((t) => t.id === id),
        source
      )
    })
  }
  function add(names: string[]) {
    const additions = names.map((name) => draftHero(name))
    update({ ...draft, heroes: [...draft.heroes, ...additions] })
    if (additions[0]) {
      setOpen(additions[0].key)
      const selectName = !additions[0].hero_name
      requestAnimationFrame(() => {
        editor.current
          ?.querySelector<HTMLElement>(
            selectName ? 'input[list]' : 'button[aria-expanded="true"]'
          )
          ?.focus()
      })
    }
  }
  function addFrom(label: string, names: string[]) {
    const missing = missingNames(draft.heroes, names)
    if (!missing.length) return null
    return (
      <button
        key={label}
        type="button"
        className={control}
        onClick={() => add(missing)}
        title={'Add ' + missing.join(', ')}
      >
        {label}
      </button>
    )
  }
  function remove(index: number, hero: HeroDraft) {
    setRemoved({ hero, index })
    const heroes = draft.heroes.filter((item) => item !== hero)
    update({ ...draft, heroes })
    setOpen(heroes[index]?.key ?? heroes[index - 1]?.key)
    requestAnimationFrame(() =>
      editor.current?.querySelector<HTMLButtonElement>('[data-undo]')?.focus()
    )
  }
  async function save() {
    if (!canSave || writing.current || pending) return
    writing.current = true
    setSaving(true)
    setError(null)
    try {
      const response = await fetch(
        '/api/playbooks/' + bossId + '/requirements',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(requirementPayload(draft, data.user_guild_code))
        }
      )
      if (response.status === 409) {
        setError(
          'The save destination changed. Copy your edits and refresh this page before saving.'
        )
        return
      }
      if (response.status === 403) {
        setError(
          'You no longer have access to save requirements. Copy your edits before leaving.'
        )
        return
      }
      if (!response.ok) throw new Error('Save failed')
      const result = await response.json()
      const entry: RequirementEntry = result?.requirement
      if (
        !entry?.id ||
        entry.boss_id !== bossId ||
        entry.meta_team_id !== draft.teamId ||
        scopeFor(entry) !== draft.scope ||
        !Array.isArray(entry.hero_requirements)
      ) {
        setError(
          'Couldn’t confirm this save. Copy your edits and refresh the guide to check the saved version.'
        )
        return
      }
      close(entry)
    } catch {
      setError(
        'Couldn’t save requirements. Your edits are still here. Try again.'
      )
    } finally {
      writing.current = false
      setSaving(false)
    }
  }

  return (
    <Panel
      title={draft.source ? 'Edit requirements' : 'Set requirements'}
      meta={
        draft.name
          ? draft.name + ' · ' + scopeLabel[draft.scope]
          : 'Choose a team and where to save it.'
      }
    >
      <form
        ref={editor}
        className="min-w-0 scroll-mt-32"
        method="post"
        tabIndex={-1}
        aria-label="Team requirements"
        aria-busy={saving}
        onSubmit={(event) => {
          event.preventDefault()
          void save()
        }}
      >
        <fieldset disabled={saving} className="min-w-0 space-y-3">
          <div className="flex min-w-0 flex-wrap items-end gap-2">
            <label className="min-w-0 flex-[1_1_8rem] text-xs font-semibold text-secondary-wh40k">
              Meta team
              <select
                className={
                  input +
                  ' [--select-arrow-space:1.5rem] [background-size:16px_16px] [background-position:right_4px_center]'
                }
                value={draft.teamId ?? ''}
                onChange={(event) =>
                  select(event.currentTarget.value || null, draft.scope)
                }
              >
                <option value="" disabled>
                  {draft.source && !draft.teamId
                    ? draft.name || 'Unclassified team'
                    : 'Choose a team'}
                </option>
                {draft.teamId && !team && (
                  <option value={draft.teamId}>
                    {draft.name || 'Unclassified team'}
                  </option>
                )}
                {metaTeams.map((t) => (
                  <option value={t.id} key={t.id}>
                    {t.team_name}
                  </option>
                ))}
              </select>
            </label>
            <div className="min-w-0 space-y-1">
              <p className="text-xs font-semibold text-secondary-wh40k">
                Save to
              </p>
              <SegmentedToggle<Scope>
                label="Save to"
                value={draft.scope}
                disabled={saving}
                options={(data.user_guild_code
                  ? [data.shared_scope, 'guild' as const]
                  : [data.shared_scope]
                ).map((value) => ({ value, label: scopeLabel[value] }))}
                onChange={(next) => select(draft.teamId, next)}
                className="[&>button]:min-h-11 [&>button]:px-2 [&>button]:text-sm"
              />
            </div>
          </div>
          {selected && (
            <>
              <div className="space-y-2">
                <h4 className="text-sm font-semibold text-primary-wh40k">
                  Hero minimums · {draft.heroes.length}
                </h4>
                <p className="text-xs leading-relaxed text-secondary-wh40k">
                  Leave a field blank for no minimum. Use Mythic for machines of
                  war.
                </p>
                {!!(team?.trigger_heroes.length || available.length) && (
                  <div className="flex flex-wrap gap-1.5 empty:hidden">
                    {!!team?.trigger_heroes.length &&
                      addFrom('Add team heroes', team.trigger_heroes)}
                    {available.map((lineup) =>
                      addFrom(
                        'Add from ' + lineup.rarity_set,
                        parseTeamComposition(lineup.team_composition)
                      )
                    )}
                  </div>
                )}
                <datalist id={listId}>
                  {catalog?.getAll().map((hero) => (
                    <option key={hero.unitId} value={hero.displayName} />
                  ))}
                </datalist>
                {draft.heroes.length > 0 ? (
                  <ul className="min-w-0 space-y-1.5">
                    {draft.heroes.map((hero, index) => (
                      <HeroRequirementCard
                        key={hero.key}
                        hero={hero}
                        expanded={hero.key === open}
                        listId={listId}
                        error={errors[index] ?? null}
                        toggle={() =>
                          setOpen(hero.key === open ? undefined : hero.key)
                        }
                        update={(value) =>
                          update({
                            ...draft,
                            heroes: draft.heroes.map((current) =>
                              current === hero ? value : current
                            )
                          })
                        }
                        remove={() => remove(index, hero)}
                      />
                    ))}
                  </ul>
                ) : (
                  <p role="status" className="text-sm text-secondary-wh40k">
                    Add at least one hero to save requirements.
                  </p>
                )}
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    className={control}
                    onClick={() => add([''])}
                  >
                    <Plus className="size-4" aria-hidden />
                    Add hero
                  </button>
                  {removed && (
                    <button
                      type="button"
                      className={control}
                      data-undo
                      onClick={() => {
                        const heroes = [...draft.heroes]
                        heroes.splice(removed.index, 0, removed.hero)
                        update({ ...draft, heroes })
                        setOpen(removed.hero.key)
                        setRemoved(null)
                        requestAnimationFrame(() =>
                          editor.current
                            ?.querySelector<HTMLInputElement>('input[list]')
                            ?.focus()
                        )
                      }}
                    >
                      <RotateCcw className="size-4" aria-hidden />
                      Undo removal
                    </button>
                  )}
                </div>
              </div>
              <label className="block text-xs font-semibold text-secondary-wh40k">
                Team notes
                <textarea
                  className={input + ' resize-y'}
                  rows={3}
                  value={draft.notes}
                  onChange={(event) =>
                    update({ ...draft, notes: event.currentTarget.value })
                  }
                />
              </label>
              <label className="flex min-h-11 w-fit cursor-pointer items-center gap-2 text-sm text-primary-wh40k">
                <input
                  type="checkbox"
                  className="size-5 accent-(--accent)"
                  checked={draft.verified}
                  onChange={(event) =>
                    update({ ...draft, verified: event.currentTarget.checked })
                  }
                />
                Mark as verified
              </label>
            </>
          )}
          <div className="space-y-2 border-t border-(--card-border) pt-2">
            {error && (
              <p
                role="alert"
                className="text-sm font-semibold text-primary-wh40k"
              >
                {error}
              </p>
            )}
            {selected && (
              <p className="text-sm wrap-anywhere text-secondary-wh40k">
                <b className="text-primary-wh40k">
                  {draft.name || 'Unclassified team'}
                </b>
                {' · '}
                {draft.scope === 'guild'
                  ? 'Only your guild'
                  : draft.scope === 'cluster'
                    ? 'Shared with your cluster'
                    : 'Shared globally'}
                {dirty ? ' · Unsaved changes' : ''}
              </p>
            )}
            <div className="flex flex-wrap items-center justify-end gap-2">
              <button
                type="button"
                className={control}
                onClick={() => request({ kind: 'close' })}
              >
                Cancel
              </button>
              {selected && (
                <button
                  type="submit"
                  disabled={!canSave || saving}
                  className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-linear-to-r/srgb from-(--cta-from) to-(--cta-to) px-3 text-sm font-semibold text-on-cta-wh40k hover:filter-none disabled:cursor-default disabled:opacity-60"
                >
                  <Save aria-hidden className="size-4 shrink-0" />
                  {saving ? 'Saving…' : 'Save ' + draft.scope + ' requirements'}
                </button>
              )}
            </div>
          </div>
        </fieldset>
      </form>
      <ConfirmDialog
        open={!!pending}
        title="Discard unsaved changes?"
        tone="warning"
        description={
          'Your edits to ' +
          (draft.name || 'this team') +
          ' (' +
          scopeLabel[draft.scope] +
          ') will be lost.'
        }
        cancelLabel="Keep editing"
        confirmLabel="Discard changes"
        onCancel={() => setPending(null)}
        onConfirm={() => {
          if (pending) {
            apply(pending)
            requestAnimationFrame(focusStart)
          }
        }}
      />
    </Panel>
  )
}

'use client'
import { useEffect, useId, useRef, useState, type FormEvent } from 'react'
import { ArrowRight, ArrowLeft } from 'lucide-react'
import { Button, SegmentedToggle } from '@tacticus/ui-kit'
import { ModalShell } from '@/app/components/ui/ModalShell'
import { ConfirmDialog } from '@/app/components/ui/ConfirmDialog'
import type { HeroCatalog } from '@/app/lib/catalogs'
import {
  MAX_NAME_LENGTH,
  MAX_NOTES_LENGTH,
  MAX_TEAMS_PER_SIDE
} from '@/app/lib/war/personal-teams'
import { useMediaQuery } from '@/app/lib/hooks/useMediaQuery'
import { useWarDraftWarning } from '../wars/_hooks/useWarDraftWarning'
import { TeamCatalog, TeamSelection, input } from './TeamCatalog'
import type { MetaTeamHero, TeamPayload, WarSide } from './types'

interface TeamFormDialogProps {
  team: TeamPayload | null
  personal?: boolean
  counts?: Record<WarSide, number>
  catalog?: HeroCatalog
  retryCatalog?: () => void
  initialSide?: WarSide
  onOpenChange: (open: boolean) => void
  onSave: (payload: TeamPayload) => Promise<void>
}

const invalidPriority = 'Enter a priority from 1 to 99 or leave it blank.'
const label = 'block min-w-0 space-y-1 text-sm font-medium'
const button = 'min-h-11 min-w-0 gap-1 px-3 text-sm'
type Section = 'details' | 'choose'
export default function TeamFormDialog({
  team,
  personal = false,
  initialSide = 'offense',
  counts,
  catalog,
  retryCatalog,
  onOpenChange,
  onSave
}: TeamFormDialogProps) {
  const desktop = useMediaQuery('(min-width: 64rem)')
  const title = useId()
  const feedback = useId()
  const priorityInput = useRef<HTMLInputElement>(null)
  const errorPanel = useRef<HTMLParagraphElement>(null)
  const [name, setName] = useState(team?.name ?? '')
  const [side, setSide] = useState<WarSide>(team?.side ?? initialSide)
  const [priority, setPriority] = useState(team?.priority?.toString() ?? '')
  const [target, setTarget] = useState(team?.use_against ?? '')
  const [notes, setNotes] = useState(team?.notes ?? '')
  const [heroes, select] = useState<MetaTeamHero[]>(team?.heroes ?? [])
  const [section, show] = useState<Section>('details')
  const [discard, confirm] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, fail] = useState('')
  const lock = useRef(false)
  const editor = useRef<HTMLFormElement>(null)
  const settings = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!error || saving) return
    const target =
      error === invalidPriority ? priorityInput.current : errorPanel.current
    target?.focus()
  }, [error, saving])
  const dirty =
    name !== (team?.name ?? '') ||
    side !== (team?.side ?? initialSide) ||
    priority !== (team?.priority?.toString() ?? '') ||
    target !== (team?.use_against ?? '') ||
    notes !== (team?.notes ?? '') ||
    JSON.stringify(heroes) !== JSON.stringify(team?.heroes ?? [])
  useWarDraftWarning(dirty)
  const chosen = section === 'choose'
  const heading = personal
    ? team
      ? 'Edit my team'
      : 'New personal team'
    : team
      ? 'Edit shared team'
      : 'New shared team'
  const data = { catalog, heroes, onChange: select, disabled: saving }
  const needsHero = heroes.length === 0
  const navigate = !desktop && (chosen || needsHero)
  const canSave = !needsHero && name.trim().length > 0
  function move(value: Section) {
    show(value)
    requestAnimationFrame(() => {
      if (value === 'choose')
        editor.current
          ?.querySelector<HTMLInputElement>('input[type=search]')
          ?.focus()
      else {
        const pane = settings.current
        pane?.focus()
        pane?.scrollIntoView?.({ block: 'start' })
        if (pane) pane.scrollTop = 0
      }
    })
  }
  function close() {
    if (lock.current) return
    if (dirty) confirm(true)
    else onOpenChange(false)
  }
  async function submit(e: FormEvent) {
    e.preventDefault()
    if (lock.current || discard) return
    if (navigate) {
      move(chosen ? 'details' : 'choose')
      return
    }
    if (!canSave) return
    const parsed = priority === '' ? null : Number(priority)
    if (
      parsed !== null &&
      (!/^[0-9]{1,2}$/.test(priority) ||
        !Number.isInteger(parsed) ||
        parsed < 1 ||
        parsed > 99)
    ) {
      fail(invalidPriority)
      show('details')
      priorityInput.current?.focus()
      return
    }
    lock.current = true
    setSaving(true)
    fail('')
    try {
      await onSave({
        name: name.trim(),
        side,
        priority: parsed,
        notes: notes.trim() || null,
        use_against: personal ? null : target.trim() || null,
        heroes
      })
      onOpenChange(false)
    } catch (reason) {
      fail(
        reason instanceof Error
          ? reason.message
          : 'Could not save the team. Try again.'
      )
    } finally {
      lock.current = false
      setSaving(false)
    }
  }
  return (
    <>
      <ModalShell
        titleId={title}
        size="xl"
        showCloseButton={false}
        onClose={saving ? undefined : close}
        contentClassName="flex h-[min(48rem,calc(100dvh_-_2rem))] flex-col overflow-hidden! bg-(--dropdown-bg-solid)! p-0!"
      >
        <form
          ref={editor}
          className="flex min-h-0 flex-1 flex-col"
          onSubmit={submit}
          noValidate
        >
          <div className="flex min-h-0 flex-1 flex-col [@media(max-height:34rem)]:overflow-y-auto [@media(max-height:34rem)]:overscroll-contain">
            <div className="grid min-w-0 shrink-0 items-center gap-x-4 gap-y-2 border-b border-(--card-border) px-3 py-2 sm:grid-cols-[minmax(12rem,0.8fr)_minmax(10rem,1fr)] sm:px-4">
              <div className="min-w-0">
                <h2
                  id={title}
                  className="text-lg leading-tight font-bold wrap-anywhere"
                >
                  {heading}
                </h2>
                <p className="mt-0.5 text-xs text-secondary-wh40k">
                  {personal
                    ? 'Only you can see this team.'
                    : 'Shared with your guild and cluster.'}
                </p>
              </div>
              <label className={label}>
                <span className="sr-only sm:not-sr-only">Team name</span>
                <input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Team name"
                  maxLength={MAX_NAME_LENGTH}
                  required
                  disabled={saving}
                  className={input + ' w-full'}
                />
              </label>
              <div className="min-w-0 sm:col-span-2 lg:hidden">
                <SegmentedToggle<Section>
                  className="w-full [&_button]:min-h-11 [&_button]:px-1.5 sm:[&_button]:text-sm"
                  label="Editor view"
                  disabled={saving}
                  value={section}
                  onChange={show}
                  options={[
                    { value: 'details', label: 'Team (' + heroes.length + ')' },
                    { value: 'choose', label: 'Add units' }
                  ]}
                />
              </div>
            </div>
            <div className="grid min-h-0 flex-1 grid-cols-1 grid-rows-1 [@media(max-height:34rem)]:flex-none [@media(max-height:34rem)]:grid-rows-[auto] lg:grid-cols-[minmax(0,0.86fr)_minmax(0,1.14fr)]">
              <div
                ref={settings}
                tabIndex={-1}
                className={
                  'min-w-0 space-y-2.5 overflow-y-auto overscroll-contain [@media(max-height:34rem)]:overflow-visible px-3 py-2.5 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-(--primary) sm:px-4 lg:block lg:border-r lg:border-(--card-border) ' +
                  (chosen ? 'hidden' : '')
                }
              >
                <div className="grid min-w-0 grid-cols-[minmax(0,1fr)_6.25rem] gap-2">
                  <label className={label}>
                    <span>Side</span>
                    <select
                      className={input + ' w-full'}
                      value={side}
                      disabled={saving || (personal && team !== null)}
                      onChange={(e) => setSide(e.target.value as WarSide)}
                    >
                      {(['offense', 'defense'] as const).map((value) => {
                        const full =
                          personal &&
                          !team &&
                          (counts?.[value] ?? 0) >= MAX_TEAMS_PER_SIDE
                        return (
                          <option key={value} value={value} disabled={full}>
                            {value === 'offense' ? 'Offense' : 'Defense'}
                            {full ? ' · full' : ''}
                          </option>
                        )
                      })}
                    </select>
                  </label>
                  <label className={label}>
                    <span>Priority</span>
                    <input
                      type="text"
                      inputMode="numeric"
                      ref={priorityInput}
                      aria-invalid={error === invalidPriority}
                      aria-describedby={
                        error === invalidPriority ? feedback : undefined
                      }
                      value={priority}
                      disabled={saving}
                      onChange={(e) => {
                        if (error === invalidPriority) fail('')
                        setPriority(e.target.value)
                      }}
                      placeholder="1–99"
                      className={input + ' w-full'}
                    />
                  </label>
                </div>
                {!personal && (
                  <label className={label}>
                    <span>Use against</span>
                    <input
                      className={input + ' w-full'}
                      disabled={saving}
                      value={target}
                      onChange={(e) => setTarget(e.target.value)}
                      maxLength={200}
                      placeholder="Target team or faction"
                    />
                  </label>
                )}
                <label className={label}>
                  <span>Notes</span>
                  <textarea
                    className={input + ' w-full resize-y py-2'}
                    disabled={saving}
                    rows={2}
                    value={notes}
                    placeholder="Optional"
                    maxLength={personal ? MAX_NOTES_LENGTH : undefined}
                    onChange={(e) => setNotes(e.target.value)}
                  />
                </label>
                <TeamSelection {...data} personal={personal} />
              </div>
              <div
                className={
                  'min-h-0 min-w-0 flex-col lg:flex ' +
                  (chosen ? 'flex' : 'hidden')
                }
              >
                <TeamCatalog {...data} retry={retryCatalog} />
              </div>
            </div>
          </div>
          <div className="flex shrink-0 flex-wrap items-center justify-between gap-x-2 gap-y-1 border-t border-(--card-border) px-3 py-2 sm:px-4">
            {error && (
              <p
                role="alert"
                id={feedback}
                tabIndex={-1}
                ref={errorPanel}
                className="max-h-[20dvh] w-full overflow-auto rounded-md border border-(--error-border) px-2 py-1.5 text-sm font-medium wrap-anywhere"
              >
                {error}
              </p>
            )}
            <Button
              type="button"
              variant="outline"
              className={button}
              disabled={saving}
              onClick={close}
            >
              Cancel
            </Button>
            <p
              role="status"
              className="hidden flex-1 text-right text-xs text-secondary-wh40k lg:block"
            >
              {!name.trim()
                ? 'Enter a team name.'
                : needsHero
                  ? 'Choose at least one unit.'
                  : dirty
                    ? 'Unsaved changes'
                    : ''}
            </p>
            {!navigate && (
              <Button
                type="submit"
                className={button}
                disabled={!canSave || saving}
                loading={saving}
                loadingText="Saving…"
              >
                Save team
              </Button>
            )}
            {navigate && (
              <Button
                className={button}
                type="button"
                disabled={saving}
                onClick={() => move(chosen ? 'details' : 'choose')}
              >
                {chosen ? (
                  <>
                    <ArrowLeft className="size-4" aria-hidden />
                    Review team
                  </>
                ) : (
                  <>
                    Choose heroes
                    <ArrowRight className="size-4" aria-hidden />
                  </>
                )}
              </Button>
            )}
          </div>
        </form>
      </ModalShell>
      <ConfirmDialog
        open={discard}
        tone="warning"
        title="Discard changes?"
        description="Your edits to this team will be lost."
        cancelLabel="Keep editing"
        confirmLabel="Discard changes"
        onCancel={() => confirm(false)}
        onConfirm={() => {
          confirm(false)
          onOpenChange(false)
        }}
      />
    </>
  )
}

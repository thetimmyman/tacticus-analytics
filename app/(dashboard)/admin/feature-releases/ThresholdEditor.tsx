'use client'

import { useEffect, useId, useRef } from 'react'
import { Button, Input, Panel } from '@tacticus/ui-kit'
import { ArrowLeft, ArrowRight } from 'lucide-react'
import { ConfirmDialog } from '@/app/components/ui/ConfirmDialog'
import { RANK_SELECT_OPTIONS } from '@/app/lib/tacticus/ranks'
import {
  changed,
  describe,
  draftOf,
  labels,
  locationKey,
  reapply,
  type Draft,
  type Threshold
} from './threshold-editor'
import type { ThresholdState } from './useGlobalThresholds'

const field =
  'min-h-11 min-w-0 w-full rounded-lg border border-(--card-border) bg-(--input-bg) py-2 pl-3 text-base text-primary-wh40k sm:text-sm'
const label = 'block text-sm font-medium text-primary-wh40k'
const button = 'min-h-11 gap-2 text-sm'
const when = new Intl.DateTimeFormat('en-US', {
  dateStyle: 'medium',
  timeStyle: 'short'
})

function Changes({ original, draft }: { original: Threshold; draft: Draft }) {
  const before = draftOf(original)
  return (
    <dl className="divide-y divide-(--card-border)">
      {changed(original, draft).map((key) => (
        <div
          className="grid gap-1 py-2 text-sm wrap-anywhere first:pt-0 last:pb-0"
          key={key}
        >
          <dt className="text-xs font-medium text-secondary-wh40k">
            {labels[key]}
          </dt>
          <dd className="flex min-w-0 items-center gap-2 tabular-nums">
            <span className="min-w-0 flex-1 whitespace-pre-wrap text-secondary-wh40k">
              <span className="sr-only">From </span>
              {describe(key, before[key])}
            </span>
            <ArrowRight className="size-4 shrink-0" aria-hidden="true" />
            <strong className="min-w-0 flex-1 whitespace-pre-wrap text-primary-wh40k">
              <span className="sr-only">To </span>
              {describe(key, draft[key])}
            </strong>
          </dd>
        </div>
      ))}
    </dl>
  )
}

function Review({ state }: { state: ThresholdState }) {
  const { editing, review, saving, setReview, confirm } = state
  if (!review || !editing) return null
  const shared = {
    open: true,
    busy: saving,
    onCancel: () => setReview(null),
    onConfirm: confirm
  }
  const { draft, original } = editing
  if (review !== 'save') {
    const load = review === 'load'
    return (
      <ConfirmDialog
        {...shared}
        tone="warning"
        title={load ? 'Load the latest threshold?' : 'Discard these changes?'}
        description={
          'This will discard your unsaved edits to ' +
          locationKey(original) +
          '.'
        }
        confirmLabel={load ? 'Load latest' : 'Discard changes'}
      />
    )
  }
  return (
    <ConfirmDialog
      {...shared}
      title={'Save ' + locationKey(original) + '?'}
      confirmLabel="Save threshold"
      description="This updates the global minimum for guilds that use it. Cached reports can take up to 30 minutes to reflect changes."
    >
      <Changes original={original} draft={draft} />
    </ConfirmDialog>
  )
}

function Latest({ state }: { state: ThresholdState }) {
  const { editing, current, conflict, applyEdits, setReview, close } = state
  if (!editing || !conflict) return null
  if (!current)
    return (
      <Panel variant="raised" title="Threshold removed">
        <p className="text-sm">
          This level is no longer available. Your draft stays here until you
          leave the editor.
        </p>
      </Panel>
    )
  const proposed = reapply(editing.original, editing.draft, current)
  const matches = !changed(current, proposed).length
  const exact = !changed(current, editing.draft).length
  return (
    <Panel
      variant="raised"
      title="Latest version"
      meta={
        current.updated_at
          ? when.format(Date.parse(current.updated_at))
          : undefined
      }
    >
      <div className="space-y-3 text-sm">
        {!!changed(editing.original, draftOf(current)).length && (
          <>
            <p className="font-semibold">Changes since you opened this level</p>
            <Changes original={editing.original} draft={draftOf(current)} />
          </>
        )}
        {matches ? (
          <>
            <p>
              {exact
                ? 'The saved values match your draft.'
                : 'Your edited fields already match the latest version.'}
            </p>
            <Button className={button} onClick={close}>
              Return to thresholds
            </Button>
          </>
        ) : (
          <>
            <p>
              Reapply only your edits to the latest version, then review these
              differences before saving.
            </p>
            <Changes original={current} draft={proposed} />
            <div className="flex flex-wrap gap-2">
              <Button className={button} onClick={applyEdits}>
                Reapply edits
              </Button>
              <Button
                className={button}
                variant="outline"
                onClick={() => setReview('load')}
              >
                Load latest
              </Button>
            </div>
          </>
        )}
      </div>
    </Panel>
  )
}

function guidance(item: Threshold) {
  switch (item.strength_level) {
    case 'Strong':
      return 'Roster scoring uses this level when global thresholds apply to the target rarity.'
    case 'Suitable':
      return 'Officer briefings check this level when a hero’s rank is known. Roster scoring also uses it when Strong is missing.'
    default:
      return 'Roster scoring normally checks Strong, then Suitable. If both are missing, it uses the lowest rank available for this rarity.'
  }
}

export function ThresholdEditor({ state }: { state: ThresholdState }) {
  const {
    editing,
    notice,
    conflict,
    update,
    saving,
    dirty,
    check,
    cancel,
    list,
    refresh
  } = state
  const id = useId()
  const heading = useRef<HTMLHeadingElement>(null)
  const form = useRef<HTMLFormElement>(null)
  const message = useRef<HTMLDivElement>(null)
  const version = editing?.original.updated_at
  useEffect(() => {
    heading.current?.focus({ preventScroll: true })
    heading.current?.scrollIntoView?.({ block: 'center' })
  }, [version])
  useEffect(() => {
    const target = notice?.field
      ? form.current?.elements.namedItem(notice.field)
      : message.current
    if ((notice || conflict || list.failed) && target instanceof HTMLElement) {
      target.focus({ preventScroll: true })
      target.scrollIntoView?.({ block: 'center' })
    }
  }, [notice, conflict, list.failed])
  if (!editing) return null
  const { draft, original } = editing
  return (
    <div className="space-y-(--kit-gap) text-primary-wh40k">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 tabIndex={-1} ref={heading} className="text-lg font-semibold">
          {original.rarity} · {original.strength_level}
        </h2>
        <Button
          onClick={cancel}
          disabled={saving}
          variant="ghost"
          className={button + ' px-2!'}
        >
          <ArrowLeft aria-hidden="true" className="size-4" />
          Cancel edit
        </Button>
      </div>
      {((notice && !notice.field) || conflict || list.failed) && (
        <div ref={message} className="space-y-2 rounded-lg" tabIndex={-1}>
          {notice && !notice.field && (
            <p
              role="alert"
              className="rounded-lg border-l-2 border-(--warning) bg-(--card-bg) p-3 text-sm"
            >
              {notice.message}
            </p>
          )}
          {list.failed && (
            <div
              role="alert"
              className="flex flex-wrap items-center gap-2 text-sm"
            >
              Couldn’t check the latest version.
              <Button variant="outline" className={button} onClick={refresh}>
                Retry thresholds
              </Button>
            </div>
          )}
          <Latest state={state} />
        </div>
      )}
      <form
        ref={form}
        noValidate
        onSubmit={(e) => {
          e.preventDefault()
          check()
        }}
        className="grid min-w-0 items-start gap-(--kit-gap) lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]"
      >
        <Panel title="Minimum requirements" meta={guidance(original)}>
          <fieldset
            disabled={saving}
            className="grid min-w-0 grid-cols-2 gap-3"
          >
            <legend className="sr-only">
              Requirements for {locationKey(original)}
            </legend>
            <div className="col-span-2 min-w-0 space-y-1">
              <label htmlFor={id + 'rank'} className={label}>
                Minimum rank
              </label>
              <select
                id={id + 'rank'}
                name="rank"
                value={draft.rank}
                onChange={(e) => update({ rank: e.target.value })}
                className={field}
              >
                {RANK_SELECT_OPTIONS.map(({ index, name }) => (
                  <option key={index} value={index}>
                    {name}
                  </option>
                ))}
              </select>
            </div>
            {(['active', 'passive'] as const).map((key) => (
              <div key={key} className="min-w-0 space-y-1">
                <label htmlFor={id + key} className={label}>
                  {labels[key]}
                </label>
                <Input
                  id={id + key}
                  name={key}
                  value={draft[key]}
                  inputMode="numeric"
                  autoComplete="off"
                  aria-invalid={notice?.field === key || undefined}
                  aria-describedby={
                    notice?.field === key ? id + 'error' : id + 'limits'
                  }
                  className="min-h-11 min-w-0 text-base tabular-nums sm:text-sm"
                  onChange={(e) => update({ [key]: e.target.value })}
                />
              </div>
            ))}
            <div className="col-span-2 space-y-1">
              {notice?.field && (
                <p
                  id={id + 'error'}
                  role="alert"
                  className="rounded-md border-l-2 border-(--warning) bg-(--bg-secondary) p-2 text-sm"
                >
                  {notice.message}
                </p>
              )}
              <p id={id + 'limits'} className="text-xs text-secondary-wh40k">
                Enter a level from 0 to 60. Leave blank for no minimum. Zero
                still requires a recorded level.
              </p>
            </div>
            <div className="col-span-2 min-w-0 space-y-1">
              <label htmlFor={id + 'notes'} className={label}>
                Notes
              </label>
              <textarea
                className={field + ' block resize-y pr-3'}
                id={id + 'notes'}
                rows={3}
                value={draft.notes}
                onChange={(e) => update({ notes: e.target.value })}
              />
            </div>
          </fieldset>
        </Panel>
        <Panel
          title="Your changes"
          meta={
            original.updated_at
              ? 'Editing the version saved ' +
                when.format(Date.parse(original.updated_at))
              : undefined
          }
        >
          <div className="space-y-3">
            {dirty ? (
              <Changes original={original} draft={draft} />
            ) : (
              <p className="text-sm text-secondary-wh40k">No changes yet.</p>
            )}
            {conflict && (
              <p className="text-sm">
                Check the latest version above before saving.
              </p>
            )}
            {!list.data && !list.failed && (
              <p role="status" className="text-sm">
                Checking the latest version…
              </p>
            )}
            <Button
              type="submit"
              disabled={!dirty || saving || !list.data || conflict}
              className={button + ' w-full'}
            >
              Review changes
            </Button>
          </div>
        </Panel>
      </form>
      <Review state={state} />
    </div>
  )
}

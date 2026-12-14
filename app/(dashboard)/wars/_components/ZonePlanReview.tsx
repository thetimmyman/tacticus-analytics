'use client'
import { useId } from 'react'
import { Button } from '@tacticus/ui-kit'
import { ModalShell } from '@/app/components/ui/ModalShell'
import { zoneDisplayName } from '@/app/lib/war/war-naming'
import type { DraftControls } from './useZoneDraft'
import type { Label } from './zoneManagementShared'

export function ZonePlanReview({
  draft,
  label
}: {
  draft: DraftControls
  label: Label
}) {
  const title = useId()
  const { dialog, open, confirm, busy, failure, changes } = draft
  if (!dialog) return null
  const saving = dialog === 'review',
    reloading = dialog === 'reload'
  const action = saving
    ? 'Save plan'
    : reloading
      ? 'Reload saved plan'
      : 'Discard draft'
  const cancel = () => open()
  return (
    <ModalShell
      size="md"
      onClose={cancel}
      titleId={title}
      closeLabel="Close review"
      showCloseButton={!busy}
    >
      <div>
        <h2 className="text-lg font-bold" id={title}>
          {saving ? 'Review defense plan' : action + '?'}
        </h2>
        <p className="mt-1 text-sm text-secondary-wh40k">
          {saving
            ? 'These assignments are shared across wars using the same zones. Saving updates the guild plan only. It does not change the game.'
            : 'You will lose these unsaved changes.'}
        </p>
      </div>
      <div
        className="max-h-[42dvh] overflow-auto rounded-lg border border-(--card-border)"
        role="region"
        aria-label="Changed zones"
        tabIndex={0}
      >
        <ul className="divide-y divide-(--card-border)">
          {changes.map((c) => (
            <li key={c.zoneId} className="p-2 text-sm">
              <h3 className="font-semibold">{zoneDisplayName(c.zoneId)}</h3>
              <dl className="mt-1 grid grid-cols-2 gap-2 wrap-anywhere">
                <div>
                  <dt className="text-xs text-secondary-wh40k">Before</dt>
                  <dd>{c.before.map(label).join(', ') || 'Unassigned'}</dd>
                </div>
                <div>
                  <dt className="text-xs text-secondary-wh40k">Draft</dt>
                  <dd>{c.after.map(label).join(', ') || 'Unassigned'}</dd>
                </div>
              </dl>
            </li>
          ))}
        </ul>
      </div>
      {failure && (
        <p role="alert" className="text-sm font-medium">
          {failure === 'conflict'
            ? 'Another officer changed the plan. Your draft is intact. Reload the saved plan before making these edits again.'
            : failure === 'read'
              ? 'Couldn’t reload the plan. Your draft is intact. Try again.'
              : 'Couldn’t confirm the save. Your draft is intact. Try again to check the latest assignments.'}
        </p>
      )}
      <div className="flex flex-wrap justify-end gap-2">
        <Button
          type="button"
          variant="outline"
          className="min-h-11"
          disabled={busy}
          onClick={cancel}
        >
          Keep editing
        </Button>
        {failure === 'conflict' ? (
          <Button
            type="button"
            className="min-h-11"
            onClick={() => open('reload')}
          >
            Review reload
          </Button>
        ) : (
          <Button
            type="button"
            className="min-h-11"
            disabled={busy || (saving && !draft.enabled)}
            onClick={() => void confirm()}
          >
            {busy ? (reloading ? 'Reloading…' : 'Saving…') : action}
          </Button>
        )}
      </div>
    </ModalShell>
  )
}

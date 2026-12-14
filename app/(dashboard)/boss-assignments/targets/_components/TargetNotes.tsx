'use client'
import { useState, useId } from 'react'
import { MessageSquare } from 'lucide-react'
import { ModalShell } from '@/app/components/ui/ModalShell'
import type { MergedRow } from '../model'
import { EncounterHeading, cancelClass, submitClass } from './TargetDialogs'

export function TargetNotes({
  row,
  season,
  canEdit,
  disabled,
  onSave
}: {
  row: MergedRow
  season: string
  canEdit: boolean
  disabled: boolean
  onSave: (row: MergedRow, notes: string) => Promise<void>
}) {
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const title = useId()
  const name = row.display_name
  if (!row.target) return null
  const { notes, season_number } = row.target
  return (
    <>
      {notes && (
        <p className="whitespace-pre-wrap text-sm text-secondary-wh40k wrap-anywhere">
          {notes}
        </p>
      )}
      {canEdit && (
        <button
          type="button"
          aria-haspopup="dialog"
          disabled={disabled}
          data-testid="targets-mutation-control"
          className="inline-flex min-h-11 min-w-11 items-center justify-center gap-1 rounded-lg px-1.5 text-xs font-medium hover:bg-(--hover-bg)"
          aria-label={'Edit target notes for ' + name}
          onClick={() => {
            setDraft(notes ?? '')
            setError(null)
            setEditing(true)
          }}
        >
          <MessageSquare className="size-4" aria-hidden /> Notes
        </button>
      )}
      {editing && canEdit && (
        <ModalShell
          size="sm"
          titleId={title}
          onClose={saving ? undefined : () => setEditing(false)}
          showCloseButton={false}
          closeOnBackdropClick={false}
        >
          <EncounterHeading
            title="Target notes"
            id={title}
            row={row}
            season={season}
          />
          <form
            className="space-y-3"
            onSubmit={async (e) => {
              e.preventDefault()
              if (saving || disabled) return
              setSaving(true)
              setError(null)
              try {
                await onSave(row, draft)
                setEditing(false)
              } catch {
                setError(
                  'The note could not be saved. Your draft is still here. Try again.'
                )
              } finally {
                setSaving(false)
              }
            }}
          >
            {season_number === '' && (
              <p className="text-sm text-secondary-wh40k">
                This note also appears in other seasons that use the shared
                fallback.
              </p>
            )}
            <textarea
              disabled={saving}
              value={draft}
              rows={4}
              className="w-full rounded-lg border border-(--card-border) bg-(--bg-primary) p-2.5 text-base text-primary-wh40k"
              maxLength={500}
              aria-label={'Target notes for ' + name}
              onChange={(e) => setDraft(e.target.value)}
            />
            <p className="text-right text-xs text-secondary-wh40k tabular-nums">
              {draft.length} / 500
            </p>
            {error && (
              <p role="alert" className="text-sm font-semibold">
                {error}
              </p>
            )}
            <div className="flex flex-wrap justify-end gap-2">
              <button
                type="button"
                className={cancelClass}
                disabled={saving}
                onClick={() => setEditing(false)}
              >
                Cancel
              </button>
              <button
                type="submit"
                className={submitClass}
                disabled={saving || disabled}
              >
                {saving ? 'Saving…' : 'Save target notes'}
              </button>
            </div>
          </form>
        </ModalShell>
      )}
    </>
  )
}

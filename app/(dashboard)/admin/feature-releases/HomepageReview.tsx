'use client'

import { ConfirmDialog } from '@/app/components/ui/ConfirmDialog'
import { publicationTime } from './carousel-model'
import type { CarouselManagerState } from './useCarouselManager'

export function HomepageReview({ state }: { state: CarouselManagerState }) {
  const { review, saving, now } = state
  if (!review) return null
  const shared = {
    open: true,
    busy: saving,
    onConfirm: state.confirm,
    onCancel: () => state.request(null)
  }
  if (review.kind === 'discard' || review.kind === 'reload') {
    const discard = review.kind === 'discard'
    return (
      <ConfirmDialog
        {...shared}
        tone="warning"
        title={discard ? 'Discard this draft?' : 'Load the latest version?'}
        confirmLabel={discard ? 'Discard draft' : 'Load latest'}
        description={
          discard
            ? 'You’ll lose the changes you made in this editor.'
            : 'This replaces your unsaved changes with the current homepage update.'
        }
      />
    )
  }
  const item = review.kind === 'save' ? review.data : review.item
  const active =
    review.kind === 'visibility' ? !review.item.is_active : item.is_active
  const scheduled = active && item.starts_at && Date.parse(item.starts_at) > now
  const removing = review.kind === 'delete'
  const action = removing
    ? 'Delete update'
    : review.kind === 'visibility'
      ? active
        ? 'Show update'
        : 'Hide update'
      : !active
        ? 'Save hidden'
        : scheduled
          ? 'Schedule update'
          : review.item
            ? 'Save changes'
            : 'Publish update'
  const effect = removing
    ? 'This removes the update from the homepage list. You cannot undo this.'
    : !active
      ? 'Members won’t see this update. You can enable it later.'
      : (scheduled && item.starts_at
          ? 'Eligible from ' + publicationTime(item.starts_at)
          : 'Eligible as soon as you save') +
        (item.expires_at
          ? ', until ' + publicationTime(item.expires_at)
          : ', with no end date') +
        '.'
  return (
    <ConfirmDialog
      {...shared}
      tone={removing ? 'danger' : 'default'}
      title={action + '?'}
      confirmLabel={action}
      busyLabel={removing ? 'Deleting…' : 'Saving…'}
      description={
        <>
          <strong className="block text-base text-primary-wh40k">
            {item.title}
          </strong>
          <span className="mt-1 block">{effect}</span>
          {active && !removing && (
            <span className="mt-1 block">
              Priority {item.priority}. The ten highest priority updates appear
              on home.
            </span>
          )}
        </>
      }
    />
  )
}

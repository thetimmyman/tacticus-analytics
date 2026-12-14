'use client'

import { useEffect, useRef, useState } from 'react'
import { useAdminRead } from './useAdminRead'
import {
  prepareUpdate,
  publicationList,
  readCarousel,
  toDraft,
  type CarouselItem,
  type Draft
} from './carousel-model'
import {
  homepageEndpoint,
  saveHomepageUpdate,
  sameContent,
  type Change
} from './save-homepage-update'

type Review = Change | { kind: 'discard' } | { kind: 'reload' }
type Editing = { original: CarouselItem | null; draft: Draft }
type Notice = { message: string; warning: boolean; field?: keyof Draft }

function useSchedule(items: CarouselItem[] | null) {
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    const sync = () => setNow(Date.now())
    if (!items) return
    let next = now + 60000
    for (const item of items)
      for (const date of [item.starts_at, item.expires_at]) {
        if (date && Date.parse(date) > now)
          next = Math.min(next, Date.parse(date))
      }
    const timer = window.setTimeout(sync, Math.max(1, next - Date.now() + 1))
    document.addEventListener('visibilitychange', sync)
    return () => {
      window.clearTimeout(timer)
      document.removeEventListener('visibilitychange', sync)
    }
  }, [items, now])
  return now
}

export function useCarouselManager() {
  const list = useAdminRead(homepageEndpoint, readCarousel)
  const [editing, setEditing] = useState<Editing | null>(null)
  const [review, setReview] = useState<Review | null>(null)
  const [notice, setNotice] = useState<Notice | null>(null)
  const [saving, setSaving] = useState(false)
  const [uncertain, setUncertain] = useState(false)
  const pending = useRef(false)
  const now = useSchedule(list.data)
  const rows = publicationList(list.data ?? [], now)
  const current = editing?.original
    ? list.data?.find((row) => row.id === editing.original?.id)
    : undefined
  const conflict = !!(
    editing?.original &&
    list.data &&
    (!current || current.updated_at !== editing.original.updated_at)
  )
  const prepared = editing
    ? prepareUpdate(editing.draft, editing.original, now)
    : null
  const duplicate =
    uncertain && editing && !editing.original && prepared?.data
      ? list.data?.find((row) => sameContent(row, prepared.data))
      : undefined
  const dirty =
    !!editing &&
    JSON.stringify(editing.draft) !== JSON.stringify(toDraft(editing.original))

  function start(original: CarouselItem | null) {
    setNotice(null)
    setUncertain(false)
    setEditing({ original, draft: toDraft(original) })
  }
  function change(patch: Partial<Draft>) {
    setEditing((previous) =>
      previous ? { ...previous, draft: { ...previous.draft, ...patch } } : null
    )
    if (notice?.field) setNotice(null)
  }
  function finish() {
    setEditing(null)
    setNotice(null)
    setUncertain(false)
    setReview(null)
  }
  function copyDraft() {
    if (!editing) return
    setEditing({
      original: null,
      draft: { ...editing.draft, is_active: false }
    })
    setNotice(null)
    setUncertain(false)
  }
  function reviewDraft() {
    if (!editing || pending.current || conflict || !list.data || duplicate)
      return
    const prepared = prepareUpdate(editing.draft, editing.original, Date.now())
    if (!prepared.data) {
      setNotice({
        message: prepared.error,
        field: prepared.field,
        warning: true
      })
      return
    }
    setNotice(null)
    setReview({ kind: 'save', item: editing.original, data: prepared.data })
  }
  function cancelEdit() {
    if (dirty) setReview({ kind: 'discard' })
    else finish()
  }
  async function confirm() {
    if (!review || pending.current) return
    if (review.kind === 'discard') {
      finish()
      return
    }
    if (review.kind === 'reload') {
      setReview(null)
      if (current) start(current)
      return
    }
    if (!list.data || conflict) {
      setReview(null)
      setNotice({
        message: 'Check the latest list before saving.',
        warning: true
      })
      return
    }
    if (review.kind === 'save' && editing) {
      const checked = prepareUpdate(editing.draft, editing.original, Date.now())
      if (!checked.data) {
        setReview(null)
        setNotice({
          message: checked.error,
          field: checked.field,
          warning: true
        })
        return
      }
    }
    const expiry =
      review.kind === 'visibility' && !review.item.is_active
        ? review.item.expires_at
        : null
    if (expiry && Date.parse(expiry) <= Date.now()) {
      setReview(null)
      setNotice({
        message: 'This update expired. Edit the end time before showing it.',
        warning: true
      })
      return
    }
    pending.current = true
    setSaving(true)
    const result = await saveHomepageUpdate(review)
    pending.current = false
    setSaving(false)
    setReview(null)
    if (result.status === 'saved') {
      list.replace([
        result.item,
        ...list.data.filter((item) => item.id !== result.item.id)
      ])
      finish()
      setNotice({
        message: 'Saved “' + result.item.title + '”',
        warning: false
      })
    } else if (result.status === 'deleted') {
      list.replace(list.data.filter((item) => item.id !== result.id))
      setNotice({ message: 'Update deleted', warning: false })
    } else {
      setUncertain(result.status === 'uncertain')
      if (result.status !== 'rejected') list.refresh()
      setNotice({
        warning: true,
        message:
          result.status === 'conflict'
            ? 'This update changed or was removed. Review the latest version.'
            : result.status === 'uncertain'
              ? 'Could not confirm the change. Check the refreshed list before trying again.'
              : review.kind === 'delete'
                ? 'Could not delete this update.'
                : 'Could not save this update. Check the details and try again.'
      })
    }
  }
  return {
    editing,
    dirty,
    notice,
    review,
    saving,
    now,
    rows,
    conflict,
    current,
    duplicate,
    prepared,
    ready: list.data !== null,
    failed: list.failed,
    refresh: list.refresh,
    start,
    change,
    reviewDraft,
    confirm,
    cancelEdit,
    keepDraft: copyDraft,
    request: setReview,
    clear: () => setNotice(null)
  }
}
export type CarouselManagerState = ReturnType<typeof useCarouselManager>

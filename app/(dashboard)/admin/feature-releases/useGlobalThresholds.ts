'use client'
import { useRef, useState } from 'react'
import { useAdminRead } from './useAdminRead'
import {
  changed,
  draftOf,
  locationKey,
  normalize,
  parseThresholds,
  reapply,
  saveThreshold,
  thresholdEndpoint,
  validate,
  type Draft,
  type Threshold
} from './threshold-editor'

type Editor = { original: Threshold; draft: Draft }
type Review = 'discard' | 'load' | 'save'
type Notice = { message: string; field?: keyof Draft }

export function useGlobalThresholds() {
  const list = useAdminRead(thresholdEndpoint, parseThresholds)
  const [editing, setEditing] = useState<Editor | null>(null)
  const [notice, setNotice] = useState<Notice | null>(null)
  const [saved, setSaved] = useState('')
  const [review, setReview] = useState<Review | null>(null)
  const [saving, setSaving] = useState(false)
  const pending = useRef(false)
  const current =
    editing &&
    list.data?.find(
      (row) =>
        row.id === editing.original.id &&
        locationKey(row) === locationKey(editing.original)
    )
  const conflict = !!(
    editing &&
    list.data &&
    (!current || current.updated_at !== editing.original.updated_at)
  )
  const dirty = !!(editing && changed(editing.original, editing.draft).length)

  function start(original: Threshold, draft = draftOf(original)) {
    setNotice(null)
    setSaved('')
    setReview(null)
    setEditing({ original, draft })
  }
  function update(patch: Partial<Draft>) {
    if (pending.current) return
    setEditing(
      (previous) =>
        previous && { ...previous, draft: { ...previous.draft, ...patch } }
    )
    if (notice?.field) setNotice(null)
  }
  function close() {
    setNotice(null)
    setEditing(null)
    setReview(null)
  }
  function cancel() {
    if (pending.current) return
    if (dirty) setReview('discard')
    else close()
  }
  function applyEdits() {
    if (!editing || !current || !conflict || pending.current) return
    start(current, reapply(editing.original, editing.draft, current))
  }
  function check() {
    if (!editing || !list.data || conflict || !dirty || pending.current) return
    const invalid = validate(editing.draft)
    if (invalid) {
      setNotice(invalid)
      return
    }
    const draft = normalize(editing.draft)
    setEditing({ ...editing, draft })
    if (changed(editing.original, draft).length) {
      setNotice(null)
      setReview('save')
    } else setNotice({ message: 'These values match the saved threshold.' })
  }
  async function confirm() {
    if (!review || !editing || pending.current) return
    if (review === 'discard') {
      close()
      return
    }
    if (review === 'load') {
      if (current) start(current)
      else setReview(null)
      return
    }
    if (conflict || !list.data || !current) {
      setReview(null)
      setNotice({ message: 'Check the latest version before saving.' })
      return
    }
    pending.current = true
    setSaving(true)
    const result = await saveThreshold(editing.original, editing.draft)
    pending.current = false
    setSaving(false)
    setReview(null)
    if (result.kind === 'saved') {
      list.replace(
        list.data.map((row) => (row.id === result.item.id ? result.item : row))
      )
      close()
      setSaved(locationKey(result.item))
      return
    }
    setNotice({
      message:
        result.kind === 'changed'
          ? 'Another change arrived before yours. Check the latest values.'
          : result.kind === 'uncertain'
            ? 'Couldn’t confirm the save. Check the latest values before trying again.'
            : 'Couldn’t save the threshold. Your draft is still here.'
    })
    list.refresh()
  }
  function refresh() {
    setSaved('')
    list.refresh()
  }
  return {
    list,
    refresh,
    editing,
    current,
    conflict,
    dirty,
    saving,
    notice,
    saved,
    review,
    setReview,
    applyEdits,
    start,
    update,
    cancel,
    check,
    confirm,
    close
  }
}
export type ThresholdState = ReturnType<typeof useGlobalThresholds>

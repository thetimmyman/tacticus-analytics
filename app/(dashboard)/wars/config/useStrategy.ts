'use client'
import { useRef, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useWarDraftWarning } from '../_hooks/useWarDraftWarning'
import {
  type SavedStrategy,
  type Strategy,
  readStrategy,
  saveStrategy,
  sameStrategy
} from './settings'
type Draft = { base: SavedStrategy; values: Strategy }
type Decision = 'discard' | 'reload'

export function useStrategy(guild: string) {
  const client = useQueryClient()
  const key = ['war-strategy', guild]
  const current = useQuery({
    queryKey: key,
    queryFn: () => readStrategy(guild),
    retry: false,
    staleTime: 60000
  })
  const [draft, edit] = useState<Draft>()
  const [feedback, report] = useState<
    'saved' | 'discarded' | 'reloaded' | 'conflict' | 'error' | 'reload-error'
  >()
  const [decision, ask] = useState<Decision>()
  const lock = useRef(false)
  const [busy, wait] = useState<'saving' | 'reloading'>()
  const base = draft?.base ?? current.data
  const values = draft?.values ?? base?.values
  const dirty = !!draft
  const conflict =
    feedback === 'conflict' ||
    feedback === 'reload-error' ||
    !!(
      draft &&
      current.data &&
      (current.data.version !== draft.base.version ||
        current.data.exists !== draft.base.exists)
    )
  useWarDraftWarning(dirty)
  function change(patch: Partial<Strategy>) {
    if (!values || !base || lock.current) return
    const next = { ...values, ...patch }
    if (!conflict) report(undefined)
    edit(
      !conflict && sameStrategy(base.values, next)
        ? undefined
        : { base, values: next }
    )
  }
  function confirm() {
    if (lock.current) return
    if (decision === 'discard') {
      edit(undefined)
      report('discarded')
      ask(undefined)
    } else if (decision === 'reload') void apply('reloading')
  }
  async function apply(action: 'saving' | 'reloading') {
    if (
      lock.current ||
      !draft ||
      (action === 'saving' && (current.isError || conflict))
    )
      return
    lock.current = true
    wait(action)
    report(undefined)
    try {
      const result =
        action === 'saving'
          ? await saveStrategy(guild, draft.base, draft.values)
          : await readStrategy(guild)
      if (!result) {
        report('conflict')
        return
      }
      await client.cancelQueries({ queryKey: key })
      client.setQueryData(key, result)
      const mapKey = ['guildWarSettings', guild]
      await client.cancelQueries({ queryKey: mapKey })
      client.setQueryData(mapKey, {
        preferred_battlefield_level: result.values.preferred_battlefield_level
      })
      edit(undefined)
      report(action === 'saving' ? 'saved' : 'reloaded')
    } catch {
      report(action === 'saving' ? 'error' : 'reload-error')
    } finally {
      ask(undefined)
      wait(undefined)
      lock.current = false
    }
  }
  return {
    current,
    values,
    change,
    decision,
    confirm,
    feedback,
    conflict,
    busy,
    dirty,
    ask: (next?: Decision) => {
      if (!lock.current) ask(next)
    },
    save: () => void apply('saving')
  }
}

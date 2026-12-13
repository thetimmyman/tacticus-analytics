'use client'
import { useEffect, useRef, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { readPlan, savePlan } from './zone-storage'
import { planChanges, type Plan } from './zone-plan'

type Draft = { base: Plan; plan: Plan; undo: Plan[] }
type Dialog = 'review' | 'discard' | 'reload'
const empty: Plan = new Map()
export function useZoneDraft(guild: string, canManage: boolean) {
  const client = useQueryClient()
  const key = ['war-defense-plan', guild]
  const saved = useQuery({
    queryKey: key,
    queryFn: () => readPlan(guild),
    enabled: !!guild,
    retry: false,
    staleTime: 30_000
  })
  const [draft, edit] = useState<Draft>()
  const [dialog, show] = useState<Dialog>()
  const [status, report] = useState('')
  const [failure, setFailure] = useState<'save' | 'conflict' | 'read'>()
  const lock = useRef(false)
  const [busy, wait] = useState(false)
  const base = draft?.base ?? saved.data ?? empty
  const plan = draft?.plan ?? base
  const changes = planChanges(base, plan)
  const dirty = changes.length > 0
  const enabled = canManage && !!saved.data && !saved.isError
  useEffect(() => {
    if (!dirty) return
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault()
      event.returnValue = ''
    }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [dirty])

  function change(next: Plan, message: string) {
    if (!enabled || lock.current) return
    if (!planChanges(plan, next).length) {
      report('No changes to apply.')
      return
    }
    edit(
      planChanges(base, next).length
        ? { base, plan: next, undo: [...(draft?.undo ?? []), plan].slice(-30) }
        : undefined
    )
    report(message)
    setFailure(undefined)
  }
  function undo() {
    if (!enabled || !draft || lock.current) return
    const last = draft.undo.at(-1)
    if (last)
      edit(
        draft.undo.length === 1 && !planChanges(base, last).length
          ? undefined
          : { ...draft, plan: last, undo: draft.undo.slice(0, -1) }
      )
    report('Last change undone.')
    setFailure(undefined)
  }
  function open(view?: Dialog) {
    if (lock.current) return
    setFailure(undefined)
    show(view)
  }
  async function confirm() {
    if (!dialog || lock.current || !canManage) return
    if (dialog === 'discard') {
      edit(undefined)
      report('Draft discarded.')
      open()
      return
    }
    if (dialog === 'review' && (!dirty || !enabled)) return
    lock.current = true
    wait(true)
    setFailure(undefined)
    try {
      const stored =
        dialog === 'reload'
          ? await readPlan(guild)
          : await savePlan(guild, changes)
      if (!stored) {
        setFailure('conflict')
        return
      }
      await client.cancelQueries({ queryKey: key })
      client.setQueryData(key, stored)
      edit(undefined)
      report(
        dialog === 'reload'
          ? 'Latest saved plan loaded.'
          : 'Defense plan saved.'
      )
      show(undefined)
    } catch {
      setFailure(dialog === 'reload' ? 'read' : 'save')
    } finally {
      lock.current = false
      wait(false)
    }
  }
  return {
    saved,
    plan,
    changes,
    enabled,
    dirty,
    canUndo: Boolean(draft?.undo.length),
    busy,
    status,
    report,
    dialog,
    failure,
    open,
    confirm,
    change,
    undo
  }
}
export type DraftControls = ReturnType<typeof useZoneDraft>

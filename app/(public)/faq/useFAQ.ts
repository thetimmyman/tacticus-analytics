'use client'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useReadingSection } from '@/app/components/ui/useReadingSection'
import { matchTopics, topics } from './questions'

function destination(id: string) {
  for (const topic of topics) {
    const question =
      topic.id === id
        ? topic.items[0]
        : topic.items.find((item) => item.id === id)
    if (question) return { topic: topic.id, question: question.id, id }
  }
  return null
}

export function useFAQ() {
  const input = useRef<HTMLInputElement>(null)
  const [query, search] = useState('')
  const [target, pointTo] = useState<ReturnType<typeof destination>>(null)
  const [open, setOpen] = useState(() => new Set(['about-tacticus-analytics']))
  const results = useMemo(() => matchTopics(query), [query])
  const ids = useMemo(() => results.map((t) => t.id), [results])
  const active = useReadingSection(ids, target?.topic)
  const visible = results.flatMap((t) => t.items.map((q) => q.id))
  const all = visible.length > 0 && visible.every((id) => open.has(id))

  const reveal = useCallback((id: string) => {
    const dest = destination(id)
    if (dest) {
      search('')
      setOpen((previous) => new Set(previous).add(dest.question))
    }
    pointTo(dest)
  }, [])
  useEffect(() => {
    const follow = () => reveal(window.location.hash.slice(1))
    follow()
    window.addEventListener('hashchange', follow)
    return () => window.removeEventListener('hashchange', follow)
  }, [reveal])
  useEffect(() => {
    if (!target) return
    const node = document.getElementById(target.id)
    node?.focus({ preventScroll: true })
    node?.scrollIntoView?.({ block: 'start' })
  }, [target])

  function jump(id: string) {
    if (!destination(id)) return
    if (window.location.hash !== '#' + id)
      window.history.pushState(window.history.state, '', '#' + id)
    reveal(id)
  }
  function reset() {
    search('')
    input.current?.focus({ preventScroll: true })
    input.current?.scrollIntoView?.({ block: 'nearest' })
  }
  function toggle(id: string) {
    setOpen((previous) => {
      const next = new Set(previous)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }
  function toggleAll() {
    setOpen((previous) => {
      const next = new Set(previous)
      for (const id of visible) {
        if (all) next.delete(id)
        else next.add(id)
      }
      return next
    })
  }
  return {
    input,
    query,
    search,
    reset,
    results,
    open,
    toggle,
    toggleAll,
    all,
    count: visible.length,
    jump,
    active
  }
}

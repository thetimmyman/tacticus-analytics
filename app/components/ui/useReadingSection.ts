'use client'

import { useEffect, useState } from 'react'

// Read the current section without writing history. An explicit link near
// the bottom can be in view even when the page cannot scroll it to the top.
export function useReadingSection(ids: readonly string[], linked?: string) {
  const [current, setCurrent] = useState<string | undefined>(ids[0])
  useEffect(() => {
    const sections = ids.flatMap((id) => document.getElementById(id) ?? [])
    let frame = 0
    const update = () => {
      frame = 0
      const line = Math.min(145, window.innerHeight * 0.5)
      const positions = sections.map((section) => ({
        id: section.id,
        rect: section.getBoundingClientRect()
      }))
      const requested = positions.find((section) => section.id === linked)
      const following = positions.find((section) => section.rect.bottom > line)
      const first = positions[0]
      const last = positions.at(-1)
      // A short final section may never reach the reading line. Only
      // switch early when the browser cannot scroll any further.
      const atEnd =
        first &&
        first.rect.top < 0 &&
        Math.ceil(window.scrollY + window.innerHeight) >=
          document.documentElement.scrollHeight
      if (
        requested &&
        requested.rect.bottom > line &&
        requested.rect.top < window.innerHeight - 48
      ) {
        setCurrent(requested.id)
      } else {
        setCurrent(atEnd ? last?.id : (following?.id ?? last?.id))
      }
    }
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(update)
    }
    const observer =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(schedule)
        : null
    for (const element of sections) observer?.observe(element)
    window.addEventListener('scroll', schedule, { passive: true })
    window.addEventListener('resize', schedule)
    update()
    return () => {
      observer?.disconnect()
      window.removeEventListener('scroll', schedule)
      window.removeEventListener('resize', schedule)
      if (frame) cancelAnimationFrame(frame)
    }
  }, [ids, linked])
  return current
}

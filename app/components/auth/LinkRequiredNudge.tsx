'use client'

import { useEffect } from 'react'

interface LinkRequiredNudgeProps {
  active: boolean
  targetId?: string
}

export default function LinkRequiredNudge({
  active,
  targetId = 'connected-accounts'
}: LinkRequiredNudgeProps) {
  useEffect(() => {
    if (!active) return
    const el = document.getElementById(targetId)
    if (!el) return

    const reduced = window.matchMedia?.(
      '(prefers-reduced-motion: reduce)'
    )?.matches
    el.scrollIntoView({
      behavior: reduced ? 'instant' : 'smooth',
      block: 'start'
    })
    el.focus({ preventScroll: true })
    const highlight = [
      'ring-2',
      'ring-(--primary)',
      'ring-offset-2',
      'ring-offset-(--bg-primary)'
    ]
    el.classList.add(...highlight)
    const clear = () => el.classList.remove(...highlight)
    const timer = setTimeout(clear, 1800)
    return () => {
      clearTimeout(timer)
      clear()
    }
  }, [active, targetId])

  return null
}

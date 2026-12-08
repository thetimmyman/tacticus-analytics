'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { Check, Copy } from 'lucide-react'
import { cn } from './cn'

type CopyState = 'idle' | 'copied' | 'failed'

const COPIED_RESET_MS = 2000
export const COPY_FAILED_MESSAGE =
  'Could not copy. Select the value and copy it by hand.'

/** Keeps the start and end of a long identifier; short values are returned whole. */
export function shortenId(value: string, maxChars = 16): string {
  if (value.length <= maxChars) return value
  const keep = Math.max(2, maxChars - 1)
  const head = Math.ceil(keep * 0.6)
  const tail = keep - head
  return `${value.slice(0, head)}…${value.slice(-tail)}`
}

export interface CopyableIdProps {
  /** The full value; this is what is copied. */
  value: string
  /** What the value is, e.g. "player ID". Names the button. */
  label: string
  /** Longest displayed length before the middle is elided. */
  maxChars?: number
  className?: string
}

/**
 * A shortened identifier in monospace with a copy button. Activating the button
 * copies the full value, says "Copied" through a polite live region and shows a
 * check for two seconds. A clipboard failure leaves a visible message.
 */
export function CopyableId({
  value,
  label,
  maxChars = 16,
  className
}: CopyableIdProps) {
  const [state, setState] = useState<CopyState>('idle')
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current)
    },
    []
  )

  const copy = useCallback(async () => {
    if (timer.current) clearTimeout(timer.current)
    try {
      await navigator.clipboard.writeText(value)
      setState('copied')
      timer.current = setTimeout(() => setState('idle'), COPIED_RESET_MS)
    } catch {
      setState('failed')
    }
  }, [value])

  const Icon = state === 'copied' ? Check : Copy

  return (
    <span
      className={cn(
        'inline-flex min-w-0 flex-wrap items-center gap-1',
        className
      )}
    >
      <code
        title={value}
        className="min-w-0 break-all font-mono text-xs text-primary-wh40k sm:text-sm"
      >
        {shortenId(value, maxChars)}
      </code>
      <button
        type="button"
        onClick={copy}
        aria-label={`Copy ${label}`}
        className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-md text-secondary-wh40k hover:bg-(--hover-bg) hover:text-primary-wh40k focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-(--accent) sm:h-7 sm:w-7"
      >
        <Icon
          className={cn('h-4 w-4', state === 'copied' && 'text-(--success)')}
          aria-hidden="true"
        />
      </button>
      <span
        role="status"
        aria-live="polite"
        className={
          state === 'failed'
            ? 'basis-full text-micro text-primary-wh40k sm:text-xs'
            : 'sr-only'
        }
      >
        {state === 'copied'
          ? 'Copied'
          : state === 'failed'
            ? COPY_FAILED_MESSAGE
            : ''}
      </span>
    </span>
  )
}

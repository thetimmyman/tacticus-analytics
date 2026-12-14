'use client'

import { useState } from 'react'

export function RevealEmail({ email }: { email: string }) {
  const [visible, setVisible] = useState(false)
  return (
    <>
      <button
        type="button"
        aria-expanded={visible}
        onClick={() => setVisible(!visible)}
        className="inline-flex min-h-11 items-center rounded-md px-1 text-sm font-semibold text-(--accent) underline underline-offset-4"
      >
        {visible ? 'Hide email address' : '[Click to reveal email address]'}
      </button>
      {visible && (
        <span
          role="status"
          className="block select-all font-mono text-sm font-medium wrap-anywhere"
        >
          {email}
        </span>
      )}
    </>
  )
}

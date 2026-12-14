'use client'
import { useState } from 'react'
import { Check, ChevronDown, Copy } from 'lucide-react'
import { Button } from '@tacticus/ui-kit'

const REFERRAL_CODE = 'NOD-08-POD'
export function AtlasGuide() {
  const [feedback, setFeedback] = useState<'copied' | 'manual' | null>(null)
  async function copy() {
    try {
      await navigator.clipboard.writeText(REFERRAL_CODE)
      setFeedback('copied')
    } catch {
      setFeedback('manual')
    }
  }
  return (
    <footer className="space-y-1 rounded-xl border border-(--card-border) bg-(--card-bg) px-(--kit-pad) text-sm text-secondary-wh40k">
      <details className="group">
        <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 font-medium text-primary-wh40k [&::-webkit-details-marker]:hidden">
          How to read Meta Atlas{' '}
          <ChevronDown
            aria-hidden="true"
            className="size-4 shrink-0 group-open:rotate-180"
          />
        </summary>
        <div className="mb-3 grid gap-(--kit-gap) lg:grid-cols-3">
          <p>
            Best Teams uses anonymous results from participating guilds. Each
            lineup has at least 10 recorded attacks against that opponent at
            that stage.
          </p>
          <p>
            <strong className="text-primary-wh40k">P90</strong> is the damage at
            the 90th percentile. Roughly one attack in ten reaches or exceeds
            it. Check the average to see how the lineup usually performs.
          </p>
          <p>
            <strong className="text-primary-wh40k">Sample size</strong> counts
            attacks. Under 30 is a small sample, 30–99 is medium and 100 or more
            is large. More attacks give a steadier picture.
          </p>
        </div>
      </details>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-(--card-border) py-2">
        <span className="mr-auto">Support Towen with this referral code</span>
        <code className="select-all font-semibold text-primary-wh40k">
          {REFERRAL_CODE}
        </code>
        <Button
          className="min-h-11 gap-2 text-sm"
          variant="outline"
          onClick={() => void copy()}
        >
          <Copy className="size-4" aria-hidden="true" />
          Copy code
        </Button>
        <span className="inline-flex items-center gap-1" role="status">
          {feedback === 'copied' ? (
            <>
              <Check className="size-4" aria-hidden="true" />
              Copied
            </>
          ) : feedback === 'manual' ? (
            'Select the code to copy it manually.'
          ) : null}
        </span>
      </div>
    </footer>
  )
}

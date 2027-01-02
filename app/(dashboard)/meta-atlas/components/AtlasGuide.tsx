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
            <strong className="text-primary-wh40k">Typical damage</strong> is
            what an ordinary player deals with the lineup at this fight’s usual
            hero power. We adjust for how strong each player and their heroes
            are, so a lineup doesn’t win because strong players like it.
          </p>
          <p>
            <strong className="text-primary-wh40k">The range</strong> is how
            sure we are of that figure, not how far single hits spread. Lineups
            whose ranges overlap a lot can’t be told apart, so bring the one you
            have built. Lineups used by under 10 players are never ranked.
          </p>
          <p>
            <strong className="text-primary-wh40k">The data</strong> is real
            raid hits from participating guilds, weak ones included, with no
            simulated results. We add up to five seasons, but only when the
            boss, stage and map were the same.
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

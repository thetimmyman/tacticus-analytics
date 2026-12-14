'use client'

/**
 * Token-alert nudge card on the member's stats page; dismissal is shared and permanent.
 * Inline color-mix tints because Tailwind drops /N on var().
 */

import { memo } from 'react'
import Link from 'next/link'
import { BellRing, ChevronRight } from 'lucide-react'
import { useTokenAlertNudge } from '@/app/components/token-usage/hooks/useTokenAlertNudge'
import {
  TOKEN_ALERT_NUDGE_TITLE,
  tokenAlertNudgeCta,
  tokenAlertNudgeHref
} from '@/app/components/token-usage/token-alert-nudge-content'

const accentMix = (percent: number) =>
  `color-mix(in srgb, var(--accent) ${percent}%, transparent)`

function TokenAlertNudgeCard() {
  const { eligible, linked, dismissed, dismiss } = useTokenAlertNudge()

  if (!eligible || dismissed) return null

  return (
    <section
      aria-labelledby="token-alert-nudge-title"
      className="rounded-xl border border-(--card-border) bg-(--card-bg) p-4 sm:p-5"
    >
      <div className="flex items-start gap-3 sm:gap-4">
        <span
          className="grid h-9 w-9 shrink-0 place-items-center rounded-lg text-primary-wh40k"
          style={{ backgroundColor: accentMix(14) }}
        >
          <BellRing className="h-5 w-5" aria-hidden />
        </span>

        <div className="min-w-0 flex-1">
          <p className="text-xs font-semibold uppercase tracking-wider text-secondary-wh40k">
            New feature
          </p>
          <h2
            id="token-alert-nudge-title"
            className="mt-0.5 text-base font-semibold text-primary-wh40k"
          >
            {TOKEN_ALERT_NUDGE_TITLE}
          </h2>
          <p className="mt-1 text-sm text-secondary-wh40k">
            Get a Discord DM when your raid tokens are full, a set number of
            minutes before they cap, or every time you gain one.
          </p>
          {!linked && (
            <p className="mt-1 text-xs text-secondary-wh40k">
              Token alerts need a linked Discord account.
            </p>
          )}

          {/* Column on narrow phones so the CTA never crowds the dismiss control. */}
          <div className="mt-3 flex flex-col items-start gap-2 sm:flex-row sm:items-center sm:gap-3">
            <Link
              href={tokenAlertNudgeHref(linked)}
              className="inline-flex min-h-11 items-center gap-1.5 rounded-lg bg-linear-to-r/srgb from-(--cta-from) to-(--cta-to) px-4 py-2 text-sm font-semibold text-on-cta-wh40k hover:from-(--cta-to) hover:to-(--cta-from) hover:filter-none focus-visible:outline-2 focus-visible:outline-offset-2"
            >
              {tokenAlertNudgeCta(linked)}
              <ChevronRight className="h-4 w-4" aria-hidden />
            </Link>

            <button
              type="button"
              onClick={dismiss}
              className="inline-flex min-h-11 items-center rounded-md px-2 text-sm font-medium text-secondary-wh40k underline underline-offset-4 hover:text-primary-wh40k focus-visible:outline-2 focus-visible:outline-offset-2"
            >
              Dismiss
            </button>
          </div>
        </div>
      </div>
    </section>
  )
}

export default memo(TokenAlertNudgeCard)
export { TokenAlertNudgeCard }

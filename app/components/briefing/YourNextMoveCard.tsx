'use client'

/**
 * "Your next move" card (derive-next-move.ts). Non-attack states look different
 * and confidence is shown, so a guess never reads as a command.
 */

import { ChromeLink as Link } from '@/app/components/navigation/ChromeLink'
import {
  ArrowRight,
  Crosshair,
  Gauge,
  Pause,
  CheckCircle2,
  HelpCircle,
  Settings
} from 'lucide-react'
import { BossPortrait } from '@/app/components/ui/BossPortrait'
import type {
  NextMove,
  NextMoveReasonCode,
  NextMoveState,
  Confidence,
  PrimeTarget
} from '@/app/lib/briefing/types'

interface YourNextMoveCardProps {
  move: NextMove
}

const STATE_STYLE: Record<
  NextMoveState,
  { label: string; color: string; icon: React.ReactNode }
> = {
  attack: {
    label: 'Action available',
    color: 'var(--success)',
    icon: <Crosshair className="h-3.5 w-3.5" aria-hidden />
  },
  hold: {
    label: 'Hold',
    color: 'var(--warning)',
    icon: <Pause className="h-3.5 w-3.5" aria-hidden />
  },
  done: {
    label: 'Nothing to do now',
    color: 'var(--info)',
    icon: <CheckCircle2 className="h-3.5 w-3.5" aria-hidden />
  },
  unknown: {
    label: 'Needs your check',
    color: 'var(--text-secondary)',
    icon: <HelpCircle className="h-3.5 w-3.5" aria-hidden />
  },
  setup_required: {
    label: 'Setup required',
    color: 'var(--accent)',
    icon: <Settings className="h-3.5 w-3.5" aria-hidden />
  }
}

const CONFIDENCE_LABEL: Record<Confidence, string> = {
  high: 'High confidence',
  medium: 'Medium confidence',
  low: 'Low confidence'
}

type CheckTone = 'ok' | 'warn' | 'info'

const REASON_CHECK: Partial<
  Record<NextMoveReasonCode, { tone: CheckTone; label: string }>
> = {
  main_alive: { tone: 'ok', label: 'Main boss is up' },
  main_warded: { tone: 'warn', label: 'Main is warded' },
  clear_primes: { tone: 'warn', label: 'Clear primes first' },
  warding_unknown: { tone: 'info', label: 'Warding not confirmed' },
  main_defeated: { tone: 'info', label: 'Main defeated this loop' },
  token_available: { tone: 'ok', label: 'Raid token available' },
  no_token: { tone: 'warn', label: 'No raid token' },
  token_unknown: { tone: 'info', label: 'Token count unavailable' },
  token_at_cap: { tone: 'warn', label: 'At token cap — spend now' },
  bomb_range: { tone: 'warn', label: 'In bomb range — bombs finish it' },
  bomb_available: { tone: 'ok', label: 'Your bomb is ready' },
  no_bomb: { tone: 'warn', label: 'Your bomb is on cooldown' },
  bomb_unknown: { tone: 'info', label: 'Bomb status unavailable' },
  best_target_now: { tone: 'ok', label: 'Strongest target you can reach' },
  stronger_target_soon: { tone: 'info', label: 'Stronger target coming up' },
  value_unknown: { tone: 'info', label: 'Not enough history to rank' },
  pace_unknown: { tone: 'info', label: "Can't project upcoming targets" }
}

const TONE_COLOR: Record<CheckTone, string> = {
  ok: 'var(--success)',
  warn: 'var(--warning)',
  info: 'var(--text-secondary)'
}

function PrimeBadge({ target }: { target: PrimeTarget }) {
  const isThreshold = target.behaviour === 'threshold'
  const Icon = isThreshold ? Gauge : Crosshair
  const label =
    isThreshold && typeof target.thresholdHpPct === 'number'
      ? `↓${target.thresholdHpPct}%`
      : 'Kill'
  return (
    <span className="inline-flex items-center gap-1 rounded-full border border-(--card-border) px-1.5 py-0.5 text-xs font-bold uppercase tracking-wide text-secondary-wh40k">
      <span className="inline-flex shrink-0" aria-hidden="true">
        <Icon className="h-3 w-3" aria-hidden />
      </span>
      <span>{label}</span>
    </span>
  )
}

/** A second, textual reading keeps HP clear without colour or motion. */
function TargetPortrait({
  target
}: {
  target: NonNullable<NextMove['target']>
}) {
  const hp = Math.max(0, Math.min(100, target.hpPercentage))
  return (
    <div className="relative isolate grid size-[5.5rem] shrink-0 place-items-center sm:size-[7.5rem]">
      <svg
        className="absolute inset-0 size-full -rotate-90"
        viewBox="0 0 100 100"
        fill="none"
        aria-hidden="true"
      >
        <circle
          cx="50"
          cy="50"
          r="47"
          stroke="var(--card-border)"
          strokeWidth="4"
        />
        <circle
          cx="50"
          cy="50"
          r="47"
          pathLength="100"
          stroke="var(--primary)"
          strokeWidth="4"
          strokeDasharray={`${hp} 100`}
        />
      </svg>
      <BossPortrait
        bossName={target.name}
        variant="portrait"
        size="large"
        lazy={false}
        className="size-[82%]! rounded-full!"
      />
    </div>
  )
}

function YourNextMoveCard({ move }: YourNextMoveCardProps) {
  const style = STATE_STYLE[move.state]
  const checks = move.reasonCodes
    .map((code) => {
      const c = REASON_CHECK[code]
      return c ? { code, ...c } : null
    })
    .filter(
      (c): c is { code: NextMoveReasonCode; tone: CheckTone; label: string } =>
        Boolean(c)
    )

  return (
    <section
      className="flex min-w-0 flex-col overflow-hidden rounded-xl border border-(--card-border) bg-card-bg"
      data-testid="your-next-move-card"
      aria-label="Your next move"
    >
      <header className="flex flex-wrap items-center justify-between gap-2 border-b border-(--card-border) px-(--kit-pad) py-2.5">
        <h2 className="text-base font-semibold tracking-tight text-primary-wh40k">
          Your next move
        </h2>
        <span
          className="inline-flex items-center gap-1.5 rounded-md border px-2 py-1 text-xs font-semibold text-primary-wh40k"
          style={{
            borderColor: `color-mix(in srgb,${style.color} 50%,var(--card-border))`,
            backgroundColor: `color-mix(in srgb,${style.color} 9%,transparent)`
          }}
        >
          <span className="inline-flex shrink-0" aria-hidden="true">
            {style.icon}
          </span>
          <span>{style.label}</span>
        </span>
      </header>

      <div className="flex grow flex-col gap-2.5 p-(--kit-pad) sm:gap-3">
        <div className="flex items-center gap-3 sm:gap-5">
          {move.target && <TargetPortrait target={move.target} />}
          <div className="min-w-0 space-y-1 wrap-anywhere">
            {move.target && (
              <p className="flex flex-wrap items-center gap-x-2 text-xs font-medium text-secondary-wh40k sm:text-sm">
                <span className="font-semibold text-primary-wh40k">
                  {move.target.displayName}
                </span>
                <span>{`${move.target.levelCode} · ${move.target.encounterId === 0 ? 'Main' : `Prime ${move.target.encounterId}`}`}</span>
              </p>
            )}
            <h3 className="text-xl font-bold tracking-tight leading-tight text-primary-wh40k sm:text-2xl">
              {move.headline}
            </h3>
            {move.target && (
              <p className="text-xs tabular-nums text-secondary-wh40k sm:text-sm">
                <span className="font-bold text-primary-wh40k">{`${Math.round(move.target.hpPercentage)}%`}</span>{' '}
                HP remaining
              </p>
            )}
          </div>
        </div>
        <p className="max-w-prose text-sm leading-5 text-secondary-wh40k sm:leading-relaxed">
          {move.detail}
        </p>
        {move.primeTargets && move.primeTargets.length > 0 && (
          <ul className="space-y-1.5" aria-label="Live primes to clear">
            {move.primeTargets.map((p) => (
              <li
                key={p.encounterId}
                className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-secondary-wh40k"
              >
                <span className="font-semibold text-primary-wh40k">
                  {p.displayName}
                </span>
                <span className="text-xs uppercase tracking-wider text-secondary-wh40k">
                  {`Prime ${p.encounterId}`}
                </span>
                <span className="text-secondary-wh40k" aria-hidden>
                  ·
                </span>
                <span>{`HP ${Math.round(p.hpPercentage)}%`}</span>
                <PrimeBadge target={p} />
              </li>
            ))}
          </ul>
        )}

        {move.economy?.waitFor && (
          <div className="inline-flex max-w-full flex-wrap items-center gap-x-2 gap-y-0.5 rounded-lg border border-[color-mix(in_srgb,var(--warning)_40%,transparent)] bg-[color-mix(in_srgb,var(--warning)_5%,transparent)] px-3 py-1.5">
            <span className="text-xs font-bold uppercase tracking-wide text-primary-wh40k">
              Wait for
            </span>
            <span className="text-sm font-semibold text-primary-wh40k">
              {move.economy.waitFor.displayName}
            </span>
            <span className="text-xs text-secondary-wh40k">
              {`${move.economy.waitFor.levelCode} · +${Math.round(move.economy.waitFor.upliftPct)}% · ${move.economy.waitFor.etaLabel}`}
            </span>
          </div>
        )}

        <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
          {move.primaryAction && (
            <Link
              href={move.primaryAction.href}
              className="inline-flex min-h-11 items-center justify-between gap-3 rounded-lg bg-linear-to-r/srgb from-(--cta-from) to-(--cta-to) px-4 py-2 text-sm font-semibold text-on-cta-wh40k hover:filter-none hover:shadow-md focus-visible:outline-2 focus-visible:outline-offset-2"
            >
              <span>{move.primaryAction.label}</span>
              <span className="inline-flex shrink-0" aria-hidden="true">
                <ArrowRight className="h-4 w-4" aria-hidden />
              </span>
            </Link>
          )}
          <span className="text-xs font-medium text-secondary-wh40k">
            {CONFIDENCE_LABEL[move.confidence]}
          </span>
        </div>

        {(checks.length > 0 || move.basis.length > 0) && (
          <div className="mt-auto space-y-2 border-t border-(--card-border) pt-3">
            {checks.length > 0 && (
              <ul
                className="grid gap-x-3 gap-y-1.5 sm:grid-cols-2"
                aria-label="Decision check"
              >
                {checks.map((check) => (
                  <li
                    key={check.code}
                    className="flex items-baseline gap-2 text-xs text-secondary-wh40k"
                  >
                    <span
                      className="inline-block size-2 shrink-0 rounded-full"
                      style={{ backgroundColor: TONE_COLOR[check.tone] }}
                      aria-hidden="true"
                    />
                    <span>{check.label}</span>
                  </li>
                ))}
              </ul>
            )}
            {move.basis.length > 0 && (
              <p className="text-xs tabular-nums text-secondary-wh40k">
                {move.basis.join(' · ')}
              </p>
            )}
          </div>
        )}
      </div>
    </section>
  )
}

export default YourNextMoveCard

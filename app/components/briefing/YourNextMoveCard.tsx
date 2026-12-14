'use client'

/**
 * "Your next move" card (derive-next-move.ts). Non-attack states look different
 * and confidence is shown, so a guess never reads as a command.
 */

import { ChromeLink as Link } from '@/app/components/navigation/ChromeLink'
import {
  ArrowRight,
  ChevronDown,
  AlertTriangle,
  Info,
  Crosshair,
  Gauge,
  Pause,
  CheckCircle2,
  HelpCircle,
  Settings
} from 'lucide-react'
import {
  MoveComparison,
  ArrivalBasis,
  hasMoveComparison
} from './MoveComparison'
import { formatBossHp } from '@/app/lib/briefing/format-boss-hp'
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
  best_target_now: { tone: 'ok', label: 'A token can be spent now' },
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

/** Ticks mark tenths of a full health bar. Only the text is rounded. */
function TargetPortrait({
  target,
  stop
}: {
  target: NonNullable<NextMove['target']>
  stop?: number | null
}) {
  const hp = Number.isFinite(target.hpPercentage)
    ? Math.max(0, Math.min(100, target.hpPercentage))
    : 0
  return (
    <div className="relative isolate grid size-[5.5rem] shrink-0 place-items-center @sm/move:size-[7rem] @lg/move:size-[9.5rem]">
      <svg
        className="absolute inset-0 size-full -rotate-90"
        viewBox="0 0 120 120"
        fill="none"
        aria-hidden
      >
        <circle
          cx="60"
          cy="60"
          r="53"
          stroke="var(--text-secondary)"
          strokeOpacity=".22"
          strokeWidth="6"
        />
        <circle
          cx="60"
          cy="60"
          r="53"
          pathLength="100"
          stroke="var(--primary)"
          strokeWidth="6"
          strokeDasharray={hp + ' 100'}
        />
        <circle
          cx="60"
          cy="60"
          r="58"
          pathLength="100"
          stroke="var(--text-primary)"
          strokeOpacity=".55"
          strokeWidth="3.5"
          strokeDasharray="0.38 9.62"
        />
      </svg>
      <BossPortrait
        bossName={target.name}
        variant="portrait"
        size="large"
        lazy={false}
        className="size-[78%]! rounded-full!"
      />
      <p className="absolute -bottom-1 z-10 whitespace-nowrap rounded-full border border-(--card-border) bg-(--dropdown-bg-solid) px-2 py-0.5 text-xs font-bold tabular-nums text-primary-wh40k shadow-sm @sm/move:px-2.5 @sm/move:text-sm">
        <span>{formatBossHp(target.hpPercentage, stop) + ' HP'}</span>
        <span className="sr-only"> remaining</span>
      </p>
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

  const { target, economy } = move
  const context = target
    ? [
        economy?.waitFor ? 'Now' : null,
        move.headline.includes(target.displayName) ? null : target.displayName,
        target.levelCode,
        target.encounterId === 0
          ? economy?.waitFor
            ? null
            : 'Main boss'
          : 'Prime ' + target.encounterId
      ]
        .filter(Boolean)
        .join(' · ')
    : null
  const stop = move.primeTargets?.find(
    (item) => item.encounterId === target?.encounterId
  )?.thresholdHpPct
  const showComparison = hasMoveComparison(target, economy)
  const hasReasons =
    checks.length > 0 || move.basis.length > 0 || showComparison
  const confidence = (
    <span className="font-mono text-micro font-medium uppercase tracking-[0.06em] text-secondary-wh40k">
      {CONFIDENCE_LABEL[move.confidence]}
    </span>
  )
  return (
    <section
      className="@container/move flex min-w-0 flex-col overflow-hidden rounded-xl border border-(--card-border) bg-card-bg shadow-xs"
      data-testid="your-next-move-card"
      aria-label="Your next move"
    >
      <header className="flex min-h-11 flex-wrap items-center justify-between gap-2 border-b border-(--card-border) bg-(--surface-well) px-(--kit-pad) py-2">
        <h2 className="text-sm font-semibold tracking-[-0.01em] text-primary-wh40k sm:text-base">
          Your next move
        </h2>
        <span
          className="inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 font-mono text-micro font-semibold uppercase tracking-[0.06em] text-primary-wh40k"
          style={{
            borderColor: `color-mix(in srgb,${style.color} 50%,var(--card-border))`,
            backgroundColor: `color-mix(in srgb,${style.color} 10%,transparent)`
          }}
        >
          <span className="inline-flex shrink-0" aria-hidden>
            {style.icon}
          </span>
          <span>{style.label}</span>
        </span>
      </header>
      <div
        className="flex grow flex-col justify-center gap-2.5 p-(--kit-pad) @lg/move:py-3.5"
        style={
          target
            ? {
                backgroundImage:
                  'radial-gradient(ellipse 20rem 15rem at 0% 35%, color-mix(in srgb,var(--primary) 13%,transparent), transparent)'
              }
            : undefined
        }
      >
        <div
          className={
            target
              ? 'grid grid-cols-[auto_minmax(0,1fr)] items-center gap-3 @lg/move:gap-x-5'
              : 'space-y-3'
          }
        >
          {target && (
            <div className="mb-1 @lg/move:row-span-3">
              <TargetPortrait target={target} stop={stop} />
            </div>
          )}
          <div className="min-w-0 space-y-1 wrap-anywhere">
            {context && (
              <p className="font-mono text-micro font-semibold uppercase tracking-[0.09em] text-secondary-wh40k @sm/move:text-xs">
                {context}
              </p>
            )}
            <h3 className="text-xl font-bold tracking-[-0.02em] leading-tight text-primary-wh40k @sm/move:text-2xl @xl/move:text-[1.65rem]">
              {move.headline}
            </h3>
          </div>
          <p className="col-span-full max-w-prose text-sm leading-5 text-secondary-wh40k wrap-anywhere @lg/move:col-start-2">
            {move.detail}
          </p>
          <div className="col-span-full flex flex-wrap items-center gap-x-3 gap-y-1.5 @lg/move:col-start-2">
            {move.primaryAction && (
              <Link
                href={move.primaryAction.href}
                className="inline-flex min-h-11 items-center justify-between gap-3 rounded-lg bg-linear-to-r/srgb from-(--cta-from) to-(--cta-to) px-4 py-2 text-sm font-semibold text-on-cta-wh40k hover:filter-none hover:shadow-md focus-visible:outline-2 focus-visible:outline-offset-2"
              >
                <span>{move.primaryAction.label}</span>
                <ArrowRight className="size-4 shrink-0" aria-hidden />
              </Link>
            )}
            {!hasReasons && confidence}
          </div>
        </div>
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
                <span>{`HP ${formatBossHp(p.hpPercentage, p.thresholdHpPct)}`}</span>
                <PrimeBadge target={p} />
              </li>
            ))}
          </ul>
        )}
      </div>
      {target && showComparison && (
        <MoveComparison target={target} economy={economy} />
      )}
      {hasReasons && (
        <details className="group/reasons border-t border-(--card-border) bg-(--surface-well)">
          <summary className="flex min-h-11 cursor-pointer list-none flex-wrap items-center justify-between gap-x-3 gap-y-1 px-(--kit-pad) py-2 text-primary-wh40k transition-colors hover:bg-(--hover-bg) focus-visible:outline-2 focus-visible:-outline-offset-2 [&::-webkit-details-marker]:hidden">
            <span className="inline-flex items-center gap-1.5 text-sm font-semibold">
              <ChevronDown
                className="size-4 group-open/reasons:rotate-180"
                aria-hidden
              />
              <span>Why this move?</span>
            </span>
            {confidence}
          </summary>
          <div className="space-y-2.5 px-(--kit-pad) pb-(--kit-pad) pt-1">
            {showComparison && <ArrivalBasis comparison={economy.comparison} />}
            {checks.length > 0 && (
              <ul
                className="grid gap-x-3 gap-y-2 @sm/move:grid-cols-2"
                aria-label="Decision check"
              >
                {checks.map((check) => {
                  const Icon =
                    check.tone === 'ok'
                      ? CheckCircle2
                      : check.tone === 'warn'
                        ? AlertTriangle
                        : Info
                  return (
                    <li
                      key={check.code}
                      className="flex items-start gap-2 text-sm text-secondary-wh40k"
                    >
                      <Icon
                        aria-hidden
                        className="mt-0.5 size-4 shrink-0"
                        style={{ color: TONE_COLOR[check.tone] }}
                      />
                      <span>{check.label}</span>
                    </li>
                  )
                })}
              </ul>
            )}
            {move.basis.length > 0 && (
              <p className="text-xs tabular-nums text-secondary-wh40k">
                {move.basis.join(' · ')}
              </p>
            )}
          </div>
        </details>
      )}
    </section>
  )
}

export default YourNextMoveCard

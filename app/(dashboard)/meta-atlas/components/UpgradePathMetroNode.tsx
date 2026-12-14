'use client'

import { Lock, Unlock } from 'lucide-react'
import { formatNumber } from '@tacticus/app-core/formatters'
import type { StrengthState } from '@/app/lib/meta/roster-strength'
import { normalizeHeroKey } from '../utils/hero-mapping'
import type {
  HeroInfo,
  MetroTone,
  PortraitMode,
  StepInvestmentUnit
} from './upgrade-path-metro-model'

export type MetroNodeProps = {
  label: string
  damage: number | null
  locked: boolean
  composition?: string | null
  heroes?: HeroInfo[]
  requires?: string | null
  investmentUnits?: StepInvestmentUnit[]
  unitStates?: Map<string, StrengthState> | null
  availabilityLabel?: string | null
  availabilityTone?: 'available' | 'locked' | 'invest' | null
  tone?: MetroTone
  compact?: boolean
  portraitMode?: PortraitMode
  activeBadgeLabel?: string | null
  className?: string
}

export type AvailabilityTone = MetroNodeProps['availabilityTone']

const toneStyles: Record<
  string,
  {
    card: string
    label: string
    kicker: string
    icon: string
    iconRing: string
    glow: string
  }
> = {
  current: {
    card: 'border-sky-400/40 bg-sky-500/10',
    label: 'text-sky-100',
    kicker: 'text-sky-100',
    icon: 'text-sky-300',
    iconRing: 'border-sky-400/50 bg-slate-900/80',
    glow: 'bg-sky-400/20'
  },
  next: {
    card: 'border-emerald-400/40 bg-emerald-500/10',
    label: 'text-emerald-100',
    kicker: 'text-emerald-200',
    icon: 'text-emerald-300',
    iconRing: 'border-emerald-400/50 bg-slate-900/80',
    glow: 'bg-emerald-400/20'
  },
  final: {
    card: 'border-amber-400/40 bg-amber-500/10',
    label: 'text-amber-100',
    kicker: 'text-amber-100',
    icon: 'text-amber-300',
    iconRing: 'border-amber-400/50 bg-slate-900/80',
    glow: 'bg-amber-400/20'
  },
  step: {
    card: 'border-white/10 bg-white/5',
    label: 'text-slate-100',
    kicker: 'text-slate-200',
    icon: 'text-slate-100',
    iconRing: 'border-white/10 bg-slate-900/70',
    glow: 'bg-slate-500/10'
  },
  locked: {
    card: 'border-slate-600/60 bg-slate-900/70',
    label: 'text-slate-300',
    kicker: 'text-slate-300',
    icon: 'text-slate-300',
    iconRing: 'border-slate-600/60 bg-slate-900',
    glow: 'bg-slate-500/20'
  }
}

type StrengthBadgeKey = StrengthState | 'Unknown'

const strengthBadgeStyles: Record<
  StrengthBadgeKey,
  { label: string; className: string }
> = {
  Optimal: {
    label: 'Optimal',
    className: 'border-emerald-500/40 bg-emerald-500/10 text-emerald-200'
  },
  Strong: {
    label: 'Strong',
    className: 'border-sky-500/40 bg-sky-500/10 text-sky-200'
  },
  Suitable: {
    label: 'Suitable',
    className: 'border-amber-500/40 bg-amber-500/10 text-amber-200'
  },
  Weak: {
    label: 'Weak',
    className: 'border-rose-500/40 bg-rose-500/10 text-rose-200'
  },
  Locked: {
    label: 'Locked',
    className: 'border-slate-500/40 bg-slate-500/10 text-slate-100'
  },
  Invalid: {
    label: 'Invalid',
    className: 'border-red-500/40 bg-red-500/10 text-red-200'
  },
  Unknown: {
    label: 'Unknown',
    className: 'border-slate-600/60 bg-slate-800/50 text-slate-300'
  }
}

const resolveStrengthBadge = (
  state: StrengthState | null | undefined
): { label: string; className: string } | null => {
  if (!state) return null
  const key: StrengthBadgeKey = state === 'Invalid' ? 'Unknown' : state
  return strengthBadgeStyles[key] ?? strengthBadgeStyles.Unknown
}

export function MetroNode({
  label,
  damage,
  locked,
  composition,
  heroes,
  requires,
  investmentUnits,
  unitStates,
  availabilityLabel,
  availabilityTone,
  tone = 'step',
  compact = false,
  portraitMode = 'hidden',
  activeBadgeLabel,
  className
}: MetroNodeProps) {
  const resolvedTone = locked ? 'locked' : tone
  const fallbackStyle = toneStyles.step ?? {
    card: '',
    label: '',
    kicker: '',
    icon: '',
    iconRing: '',
    glow: ''
  }
  const style = toneStyles[resolvedTone] ?? fallbackStyle
  const showDetails = !compact
  const resolvedPortraitMode: PortraitMode = showDetails ? 'full' : portraitMode
  const showHeroes = resolvedPortraitMode !== 'hidden'
  const availabilityClass =
    availabilityTone === 'locked'
      ? 'border-slate-500/40 bg-slate-500/10 text-slate-100'
      : availabilityTone === 'invest'
        ? 'border-rose-500/40 bg-rose-500/10 text-rose-200'
        : 'border-emerald-500/40 bg-emerald-500/10 text-emerald-200'
  const investmentKeys = new Set<string>()
  investmentUnits?.forEach((unit) => {
    const candidates = [unit.unitId, unit.displayName]
    candidates.forEach((value) => {
      if (!value) return
      const key = normalizeHeroKey(value)
      if (key) investmentKeys.add(key)
    })
  })
  const resolveUnitState = (name: string): StrengthState | null => {
    if (!unitStates) return null
    const key = normalizeHeroKey(name)
    if (!key) return 'Invalid'
    return unitStates.get(key) ?? 'Invalid'
  }
  const heroSizeClass =
    resolvedPortraitMode === 'micro'
      ? 'h-3.5 w-3.5'
      : resolvedPortraitMode === 'compact'
        ? 'h-6 w-6 sm:h-7 sm:w-7'
        : 'h-7 w-7 sm:h-8 sm:w-8'
  const heroGapClass =
    resolvedPortraitMode === 'micro' ? 'gap-1 sm:gap-1.5' : 'gap-1.5 sm:gap-2'
  const badgeSizeClass = 'text-[11px]'
  const labelClass = `uppercase text-xs font-semibold tracking-wide wrap-anywhere ${style.kicker}`
  const damageClass = `${style.label} font-semibold text-base tabular-nums`

  return (
    <div
      className={`relative flex flex-col items-center w-full min-w-0 ${className || ''}`}
    >
      {!locked && (
        <div
          className={`absolute -inset-2 rounded-2xl blur-xl opacity-70 ${style.glow}`}
        />
      )}
      <div
        className={`relative z-10 flex w-full flex-col items-center gap-2 rounded-xl border px-2.5 py-3 backdrop-blur-sm ${style.card}`}
      >
        {activeBadgeLabel && (
          <span className="inline-flex items-center rounded-full border border-emerald-400/40 bg-emerald-500/10 px-2 py-0.5 text-[11px] font-semibold text-emerald-200">
            {activeBadgeLabel}
          </span>
        )}
        <div className="w-full min-w-0 text-center">
          <div className="flex min-w-0 flex-wrap items-center justify-center gap-1.5">
            <div
              className={`flex h-6 w-6 items-center justify-center rounded-full border ${style.iconRing}`}
            >
              {locked ? (
                <Lock className={`h-3.5 w-3.5 ${style.icon}`} />
              ) : (
                <Unlock className={`h-3.5 w-3.5 ${style.icon}`} />
              )}
            </div>
            <div className={labelClass}>{label}</div>
          </div>
          <div className={damageClass}>
            {damage != null ? formatNumber(Math.round(damage)) : '--'}
          </div>
          {showHeroes && heroes && heroes.length > 0 ? (
            <div
              className={`mt-2 w-full min-w-0 justify-center ${showDetails ? 'grid grid-cols-3' : 'flex flex-wrap'} ${heroGapClass} sm:mt-3 ${locked ? 'opacity-85 grayscale' : ''}`}
            >
              {heroes.map((hero) => {
                const unitState = resolveUnitState(hero.name)
                const badge = resolveStrengthBadge(unitState)
                return (
                  <div
                    key={`hero-portrait-${hero.name}`}
                    className="flex min-w-0 flex-col items-center gap-1"
                  >
                    <div
                      className={`rounded-full border overflow-hidden flex items-center justify-center ${heroSizeClass} ${
                        locked
                          ? 'border-slate-600/60 bg-slate-900'
                          : investmentKeys.has(normalizeHeroKey(hero.name))
                            ? 'border-rose-400/70 bg-rose-500/10'
                            : 'border-white/20 bg-slate-800/70'
                      }`}
                      title={
                        investmentKeys.has(normalizeHeroKey(hero.name))
                          ? `${hero.name} (Needs investment)`
                          : hero.name
                      }
                    >
                      {hero.icon_url ? (
                        <img
                          src={hero.icon_url}
                          alt={showDetails ? '' : hero.name}
                          className="h-full w-full object-cover"
                          loading="lazy"
                        />
                      ) : (
                        <span className="text-[11px] text-slate-300 font-semibold">
                          {hero.name.slice(0, 2).toUpperCase()}
                        </span>
                      )}
                    </div>
                    {showDetails && (
                      <span className="text-xs font-medium wrap-anywhere text-slate-200">
                        {hero.name}
                      </span>
                    )}
                    {showDetails && badge && (
                      <span
                        className={`inline-flex items-center justify-center rounded-full border px-1 py-0.5 font-semibold leading-none whitespace-nowrap ${badgeSizeClass} ${badge.className}`}
                        title={badge.label}
                      >
                        {badge.label}
                      </span>
                    )}
                  </div>
                )
              })}
            </div>
          ) : showDetails && composition ? (
            <div
              className={`mt-2 text-[11px] ${locked ? 'text-slate-300' : 'text-slate-100'} wrap-anywhere`}
              title={composition}
            >
              {composition}
            </div>
          ) : null}
        </div>
        {showDetails && availabilityLabel && (
          <span
            className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-semibold ${availabilityClass}`}
          >
            {availabilityLabel}
          </span>
        )}
        {showDetails && locked && requires && (
          <span className="text-[11px] text-red-400 bg-red-500/10 px-2 py-0.5 rounded-full border border-red-500/20">
            Requires {requires}
          </span>
        )}
      </div>
    </div>
  )
}

'use client'

import { useState, type KeyboardEvent as ReactKeyboardEvent } from 'react'
import type { RosterInputEntry } from '@/app/lib/meta/roster-input'
import {
  buildRosterLookup,
  evaluateStrengthState,
  type HeroRequirement,
  type StrengthState,
  type StrengthThresholds
} from '@/app/lib/meta/roster-strength'
import type { UpgradeStep } from '@/app/lib/meta/types'
import { parseTeamComposition } from './TeamComparisonView'
import { normalizeHeroKey, type HeroMapping } from '../utils/hero-mapping'
import {
  parseTeamUnits,
  type MetroTone,
  type PortraitMode,
  type StepInvestmentUnit,
  type StepStrengthInfo,
  type TeamUnitInfo
} from './upgrade-path-metro-model'
import { MetroNode, type AvailabilityTone } from './UpgradePathMetroNode'
import { StepDelta } from './UpgradePathMetroConnectors'

type UpgradePathMetroProps = {
  currentTeam?: string | null
  targetTeam?: string | null
  currentDamage?: number | null
  targetDamage?: number | null
  steps: UpgradeStep[]
  currentLabel?: string
  defaultActiveIndex?: number
  activeBadgeLabel?: string | null
  heroMappings?: Map<string, HeroMapping>
  rosterEntries?: RosterInputEntry[]
  strengthThresholds?: StrengthThresholds | null
  heroOverrides?: Map<string, HeroRequirement>
  overrideMetaTeam?: string | null
}

export function UpgradePathMetro({
  currentTeam,
  targetTeam,
  currentDamage,
  targetDamage,
  steps,
  currentLabel,
  defaultActiveIndex,
  activeBadgeLabel,
  heroMappings,
  rosterEntries,
  strengthThresholds,
  heroOverrides,
  overrideMetaTeam
}: UpgradePathMetroProps) {
  const displaySteps = Array.isArray(steps) ? steps : []
  const distinctTarget = Boolean(targetTeam && targetTeam !== currentTeam)

  const rosterLookup = buildRosterLookup(rosterEntries)
  const hasHeroOverrides = Boolean(heroOverrides && heroOverrides.size > 0)
  const resolvedOverrideKey = overrideMetaTeam
    ? normalizeHeroKey(overrideMetaTeam)
    : null
  const resolvedThresholds =
    strengthThresholds && strengthThresholds.source !== 'none'
      ? strengthThresholds
      : null
  const canScoreStrength = Boolean(
    rosterLookup.hasEntries && (resolvedThresholds || hasHeroOverrides)
  )

  const buildStrengthInfo = (
    composition: string | null | undefined,
    metaTeam?: string | null
  ): StepStrengthInfo | null => {
    if (!composition || !canScoreStrength) return null
    const units = parseTeamUnits(composition, heroMappings)
    if (units.length === 0) return null
    const unitStates = new Map<string, StrengthState>()
    const needsInvestment: StepInvestmentUnit[] = []
    const lockedUnits: StepInvestmentUnit[] = []
    const useOverrides =
      hasHeroOverrides &&
      (!resolvedOverrideKey ||
        !metaTeam ||
        normalizeHeroKey(metaTeam) === resolvedOverrideKey)
    const resolveHeroOverride = (unit: TeamUnitInfo) => {
      if (!useOverrides || !heroOverrides) return null
      const candidates = [unit.unitId, unit.displayName]
      for (const value of candidates) {
        if (!value) continue
        const key = normalizeHeroKey(value)
        if (!key) continue
        const override = heroOverrides.get(key)
        if (override) return override
      }
      return null
    }

    units.forEach((unit) => {
      const rosterEntry =
        rosterLookup.find(unit.unitId) ?? rosterLookup.find(unit.displayName)
      let state: StrengthState
      if (!rosterEntry) {
        state = 'Locked'
        lockedUnits.push({ ...unit, state })
      } else {
        const heroOverride = resolveHeroOverride(unit)
        state =
          evaluateStrengthState(
            rosterEntry.raw,
            resolvedThresholds,
            heroOverride
          ) ?? 'Invalid'
        if (state === 'Weak' || state === 'Invalid') {
          needsInvestment.push({ ...unit, state })
        }
      }

      const keys = [unit.unitId, unit.displayName]
      keys.forEach((value) => {
        if (!value) return
        const key = normalizeHeroKey(value)
        if (key) unitStates.set(key, state)
      })
    })

    return { unitStates, needsInvestment, lockedUnits }
  }

  const baselineTeam = currentTeam ?? displaySteps[0]?.from_team ?? null
  const inferredBaselineDamage =
    displaySteps[0]?.new_damage_p90 != null &&
    displaySteps[0]?.damage_increase != null
      ? displaySteps[0].new_damage_p90 - displaySteps[0].damage_increase
      : null
  const baselineDamage = currentDamage ?? inferredBaselineDamage ?? null

  type ProgressionState = {
    key: string
    label: string
    composition: string | null
    damage: number | null
    step: UpgradeStep | null
    isFinal: boolean
  }

  const states: ProgressionState[] = []
  if (baselineTeam) {
    states.push({
      key: 'baseline',
      label: currentLabel || 'Current Team',
      composition: baselineTeam,
      damage: baselineDamage,
      step: null,
      isFinal: displaySteps.length === 0 && !distinctTarget
    })
  }

  displaySteps.forEach((step, index) => {
    const isFinal = index === displaySteps.length - 1
    const stepComposition = isFinal ? targetTeam || step.to_team : step.to_team
    states.push({
      key: `${step.step_index}-${index}`,
      label: isFinal ? 'Optimal' : `Step ${index + 1}`,
      composition: stepComposition || null,
      damage: step.new_damage_p90 ?? targetDamage ?? null,
      step,
      isFinal
    })
  })

  if (!displaySteps.length && distinctTarget)
    states.push({
      key: 'target',
      label: 'Target',
      composition: targetTeam ?? null,
      damage: targetDamage ?? null,
      step: null,
      isFinal: true
    })
  const stateStrengthMap = new Map<number, StepStrengthInfo>()
  if (canScoreStrength) {
    states.forEach((state, index) => {
      const strengthInfo = buildStrengthInfo(
        state.composition,
        state.step?.meta_team ?? overrideMetaTeam ?? null
      )
      if (strengthInfo) {
        stateStrengthMap.set(index, strengthInfo)
      }
    })
  }
  const resolvePortraitMode = (index: number): PortraitMode => {
    if (index === resolvedActiveIndex) return 'full'
    return 'compact'
  }

  const hasOwnershipInfo = displaySteps.some((step) => step.is_owned !== null)
  const nextBestIndex = displaySteps.findIndex((step) => {
    if (hasOwnershipInfo && step.is_owned !== true) return false
    if (currentDamage != null && step.new_damage_p90 != null) {
      return step.new_damage_p90 > currentDamage
    }
    return true
  })
  const baselineOffset = baselineTeam ? 1 : 0
  const autoActiveIndex =
    nextBestIndex >= 0 ? nextBestIndex + baselineOffset : 0
  const clampIndex = (value: number) =>
    Math.max(0, Math.min(value, states.length - 1))
  const initialActiveIndex = clampIndex(defaultActiveIndex ?? autoActiveIndex)
  const [activeIndex, setActiveIndex] = useState(initialActiveIndex)
  const [hasActiveSelection, setHasActiveSelection] = useState(false)
  const resolvedActiveIndex = hasActiveSelection
    ? clampIndex(activeIndex)
    : initialActiveIndex

  const startingIndex = clampIndex(defaultActiveIndex ?? 0)
  const selectStep = (index: number) => {
    setHasActiveSelection(true)
    setActiveIndex(index)
  }

  // Step cards are divs (they wrap connectors and nodes), so they carry the
  // button semantics and Enter/Space activation explicitly.
  const handleStepKeyDown = (
    event: ReactKeyboardEvent<HTMLDivElement>,
    index: number
  ) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault()
      selectStep(index)
    }
  }

  const resolveHeroes = (composition?: string | null) =>
    heroMappings && composition
      ? parseTeamComposition(composition, heroMappings)
      : []
  const resolveStateMeta = (state: ProgressionState, index: number) => {
    const strengthInfo = stateStrengthMap.get(index)
    const lockedUnits = strengthInfo?.lockedUnits ?? []
    const investmentUnits = strengthInfo?.needsInvestment ?? []
    const unitStates = strengthInfo?.unitStates ?? null
    const hasLockedUnits = lockedUnits.length > 0
    const hasInvestments = investmentUnits.length > 0
    const isLocked = hasLockedUnits || state.step?.is_owned === false
    const requires = hasLockedUnits
      ? lockedUnits.map((unit) => unit.displayName).join(', ')
      : isLocked
        ? state.step?.swap_in || state.step?.swapped_in
        : null
    const availabilityLabel = hasLockedUnits
      ? 'Locked'
      : hasInvestments
        ? 'Needs Investment'
        : state.step?.is_owned === true
          ? 'Available Now'
          : state.step?.is_owned === false
            ? 'Locked'
            : null
    const availabilityTone: AvailabilityTone = hasLockedUnits
      ? 'locked'
      : hasInvestments
        ? 'invest'
        : state.step?.is_owned === true
          ? 'available'
          : state.step?.is_owned === false
            ? 'locked'
            : null
    let tone: MetroTone = state.isFinal
      ? 'final'
      : index === 0
        ? 'current'
        : 'step'
    if (index === resolvedActiveIndex && !state.isFinal && index !== 0) {
      tone = 'next'
    }
    return {
      availabilityLabel,
      availabilityTone,
      investmentUnits,
      unitStates,
      isLocked,
      requires,
      tone
    }
  }

  if (states.length === 0) {
    return (
      <div className="py-6 text-center text-sm text-secondary-wh40k">
        No upgrade path available.
      </div>
    )
  }

  return (
    <div className="relative">
      <div className="sm:hidden">
        <div className="scheme-dark rounded-2xl border border-emerald-500/20 bg-black bg-linear-to-br from-slate-950/80 via-slate-900/70 to-slate-950/80 px-3 py-4 shadow-[0_12px_30px_rgba(0,0,0,0.35)] space-y-3">
          {states.map((state, index) => {
            const isActive = index === resolvedActiveIndex
            const meta = resolveStateMeta(state, index)
            return (
              <div
                key={`mobile-${state.key}`}
                role="button"
                tabIndex={0}
                aria-current={isActive ? 'step' : undefined}
                className={`metro-step-focus rounded-xl cursor-pointer ${isActive ? 'opacity-100' : 'opacity-95'}`}
                onClick={() => selectStep(index)}
                onKeyDown={(event) => handleStepKeyDown(event, index)}
              >
                {state.step && (
                  <div className="flex items-center justify-center pb-2">
                    <StepDelta
                      step={state.step}
                      heroMappings={heroMappings}
                      compact={!isActive}
                    />
                  </div>
                )}
                <MetroNode
                  label={state.label}
                  damage={state.damage}
                  locked={meta.isLocked}
                  composition={state.composition}
                  heroes={resolveHeroes(state.composition)}
                  requires={meta.requires}
                  investmentUnits={meta.investmentUnits}
                  unitStates={meta.unitStates}
                  availabilityLabel={meta.availabilityLabel}
                  availabilityTone={meta.availabilityTone}
                  tone={meta.tone}
                  compact={!isActive}
                  portraitMode={resolvePortraitMode(index)}
                  activeBadgeLabel={
                    index === startingIndex ? (activeBadgeLabel ?? null) : null
                  }
                />
              </div>
            )
          })}
        </div>
      </div>
      <div className="relative hidden sm:block">
        <div className="scheme-dark relative min-w-full rounded-2xl border border-emerald-500/20 bg-black bg-linear-to-br from-slate-950/80 via-slate-900/70 to-slate-950/80 p-3 shadow-[0_12px_30px_rgba(0,0,0,0.35)] sm:p-4">
          <div className="absolute inset-0 bg-[radial-gradient(circle_at_top,rgba(16,185,129,0.18),transparent_50%)]" />
          <div className="absolute inset-0 bg-[radial-gradient(circle_at_bottom,rgba(56,189,248,0.12),transparent_55%)]" />
          <div className="relative z-10 flex w-full flex-wrap items-end gap-3">
            {states.map((state, index) => {
              const isActive = index === resolvedActiveIndex
              const meta = resolveStateMeta(state, index)
              return (
                <div
                  key={`desktop-${state.key}`}
                  role="button"
                  tabIndex={0}
                  aria-current={isActive ? 'step' : undefined}
                  className={`metro-step-focus flex min-w-0 flex-1 basis-56 flex-col items-center gap-2 self-stretch cursor-pointer justify-end rounded-xl ${isActive ? 'opacity-100' : 'opacity-95'}`}
                  onClick={() => selectStep(index)}
                  onKeyDown={(event) => handleStepKeyDown(event, index)}
                >
                  {state.step && (
                    <StepDelta
                      step={state.step}
                      heroMappings={heroMappings}
                      compact={!isActive}
                    />
                  )}
                  <MetroNode
                    label={state.label}
                    damage={state.damage}
                    locked={meta.isLocked}
                    composition={state.composition}
                    heroes={resolveHeroes(state.composition)}
                    requires={meta.requires}
                    investmentUnits={meta.investmentUnits}
                    unitStates={meta.unitStates}
                    availabilityLabel={meta.availabilityLabel}
                    availabilityTone={meta.availabilityTone}
                    tone={meta.tone}
                    compact={!isActive}
                    portraitMode={resolvePortraitMode(index)}
                    activeBadgeLabel={
                      index === startingIndex
                        ? (activeBadgeLabel ?? null)
                        : null
                    }
                  />
                </div>
              )
            })}
          </div>
        </div>
      </div>
    </div>
  )
}

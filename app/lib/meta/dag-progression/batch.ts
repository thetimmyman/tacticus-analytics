import { initNodeSolver } from '@/app/lib/boss-assignments/init-node-solver'
import { plannerBatch } from '@/packages/solver-core/src/wasmLoader'
import type { RosterHeroInput, RosterInputEntry } from '../roster-input'
import {
  buildRosterLookup,
  evaluateStrengthState,
  getStrengthThresholdsForRaritySet,
  isMowEntry,
  type RosterLookup,
  type StrengthThresholds,
  type StrengthState
} from '../roster-strength'
import type { DagSupabaseClient } from './types'

const states = ['Invalid', 'Weak', 'Suitable', 'Strong', 'Optimal'] as const

// Only rank-based thresholds can use this kernel. Power and override rules
// stay in the scalar evaluator. Key by actual cutoffs, including late sets.
function cutoffs(t: StrengthThresholds) {
  const r = t.rankThresholds
  const a = t.abilityMinimums
  if (t.source === 'none' || !r || !a) return null
  return [r.suitable, r.strong, r.optimal, a.suitable, a.strong, a.optimal]
}

type Scores = Map<RosterHeroInput, StrengthState | null>

// One instance belongs to a single authorized POST. Teams, eligibility reads
// and inferred machine names always belong to the individual DAG.
export class DagBatch {
  readonly rarityCache = new Map<string | null, StrengthThresholds>()
  readonly bossNames = new Map<string, string>()
  private lookup?: RosterLookup
  private readonly scores = new Map<string, Scores>()
  private prepared = false

  constructor(
    readonly client: DagSupabaseClient,
    readonly roster: RosterInputEntry[] | null,
    private readonly rarities: Iterable<string>
  ) {}

  rosterLookup() {
    if (!this.lookup) {
      const lookup = buildRosterLookup(this.roster)
      const matches = new Map<string, ReturnType<RosterLookup['find']>>()
      this.lookup = {
        ...lookup,
        find(name) {
          const cached = matches.get(name)
          if (cached !== undefined) return cached
          const result = lookup.find(name)
          matches.set(name, result)
          return result
        }
      }
    }
    return this.lookup
  }

  async evaluator(
    thresholds: StrengthThresholds | null
  ): Promise<typeof evaluateStrengthState> {
    const values = thresholds && cutoffs(thresholds)
    if (!values) return evaluateStrengthState
    if (!this.prepared) {
      this.prepared = true
      const columns = new Map<string, number[]>()
      for (const rarity of new Set(this.rarities)) {
        const threshold =
          this.rarityCache.get(rarity) ??
          getStrengthThresholdsForRaritySet(rarity)
        this.rarityCache.set(rarity, threshold)
        const row = cutoffs(threshold)
        if (row) columns.set(row.join(','), row)
      }
      if (columns.size) await this.prepare(columns)
    }
    const key = values.join(',')
    const scores =
      this.scores.get(key) ?? new Map<RosterHeroInput, StrengthState | null>()
    this.scores.set(key, scores)
    return (entry, actual, override) => {
      if (!entry || actual !== thresholds || override)
        return evaluateStrengthState(entry, actual, override)
      const cached = scores.get(entry)
      if (cached !== undefined) return cached
      const state = evaluateStrengthState(entry, thresholds)
      scores.set(entry, state)
      return state
    }
  }

  private async prepare(columns: Map<string, number[]>) {
    await initNodeSolver()
    const run = plannerBatch('progression_strength')
    if (!run) return
    const { entries } = this.rosterLookup()
    const offsets = [0]
    const levels: number[] = []
    const units: number[] = []
    for (const { raw } of entries) {
      units.push(Number(isMowEntry(raw)), raw.rank ?? NaN)
      for (const { level } of raw.abilities ?? []) {
        if (typeof level === 'number' && Number.isFinite(level))
          levels.push(level)
      }
      offsets.push(levels.length)
    }
    let result: Uint8Array
    try {
      result = run(
        Float64Array.from(units),
        Uint32Array.from(offsets),
        Float64Array.from(levels),
        Float64Array.from([...columns.values()].flat())
      )
    } catch {
      return
    }
    if (
      !(result instanceof Uint8Array) ||
      result.length !== entries.length * columns.size ||
      result.some((code) => code >= states.length)
    )
      return
    let i = 0
    for (const key of columns.keys()) {
      const scores: Scores = new Map()
      for (const { raw } of entries) scores.set(raw, states[result[i++]!]!)
      this.scores.set(key, scores)
    }
  }
}

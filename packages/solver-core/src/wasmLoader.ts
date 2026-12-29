import type { SolverInputs, SolverResult } from './solver.ts'

export interface SolverWasmModule {
  as_of_encounters?(
    times: Float64Array,
    ends: Uint32Array,
    snapshot: number
  ): Uint32Array
  spend_windows?(rows: Float64Array, tick: number, max: number): Float64Array
  season_events?(
    rows: Float64Array,
    players: number,
    start: number,
    end: number
  ): Float64Array
  saved_history?(
    rows: Float64Array,
    bosses: number,
    buckets: number
  ): Float64Array
  saved_stage_medians?(rows: Float64Array, season: number): Float64Array
  boss_actuals?(rows: Float64Array, hp: Float64Array): Float64Array
  target_token_history?(hits: Float64Array, slots: Float64Array): Float64Array
  guild_token_performance?(
    baseline: Float64Array,
    slots: Float64Array,
    players: Float64Array,
    bosses: Uint32Array,
    loops: number
  ): Float64Array
  player_history?(
    rows: Float64Array,
    seasons: number,
    bosses: number
  ): Float64Array
  war_zone_captures?(
    battles: Uint32Array,
    after: Uint8Array,
    events: Uint32Array
  ): Uint8Array
  war_battle_ranking?(
    indices: Uint32Array,
    values: Float64Array,
    signals: Uint8Array,
    warCount: number,
    playerCount: number
  ): Float64Array
  roster_summaries?(input: string): Float64Array
  roster_scenarios?(input: string, full: number): Float64Array
  season_trace?(input: string): Float64Array
  hourly_activity?(hours: Uint32Array, ends: Uint32Array): Uint32Array
  guild_sessions?(
    masks: Uint32Array,
    offsets: Float64Array,
    start: number,
    end: number
  ): Float64Array
  roster_projection?(input: string): Float64Array
  war_ranking?(
    indices: Uint32Array,
    values: Float64Array,
    warCount: number,
    playerCount: number
  ): Float64Array
  lineup_missing?(
    offsets: Uint32Array,
    units: Uint32Array,
    owned: Uint8Array,
    members: number
  ): Uint32Array
  lineup_summary?: SolverWasmModule['lineup_missing']
  roster_samples?(
    offsets: Uint32Array,
    units: Uint32Array,
    owned: Uint8Array,
    benchmarks: Float64Array
  ): Float64Array
  officer_choices?(
    offsets: Uint32Array,
    units: Uint32Array,
    owned: Uint8Array,
    members: number,
    templates: Uint32Array,
    damage: Float64Array,
    queries: Uint32Array
  ): Uint32Array
  season_economy?(
    rows: Float64Array,
    regen: number,
    days: number,
    window: number,
    cap: number,
    daily: number
  ): Float64Array
  war_team?(rows: Float64Array): Float64Array
  member_gaps?(
    heroes: Float64Array,
    gates: Float64Array,
    ends: Uint32Array,
    width: number,
    global: boolean
  ): Uint32Array
  playbook_capabilities?(
    heroes: Float64Array,
    requirements: Float64Array,
    ends: Uint32Array,
    pairs: Uint32Array,
    width: number
  ): Uint8Array
  seasonal_replays?(rows: Float64Array, benchmark: number): Uint32Array
  seasonal_battle_metrics?(hits: Float64Array): Float64Array
  investment_scores?(
    demand: Float64Array,
    gates: Float64Array,
    heroes: Float64Array
  ): Float64Array
  investment_top?(
    demand: Float64Array,
    gates: Float64Array,
    heroes: Float64Array,
    ends: Uint32Array,
    order: Uint32Array,
    limit: number
  ): Float64Array
  progression_strength?(
    units: Float64Array,
    offsets: Uint32Array,
    levels: Float64Array,
    thresholds: Float64Array
  ): Uint8Array
  progression_choices?(rows: Uint32Array, damage: Float64Array): Uint32Array
  progression_scores?(rows: Int32Array, damage: Float64Array): Float64Array
  progression_paths?(
    rows: Int32Array,
    damage: Float64Array,
    order: Int32Array
  ): Uint32Array
  progression_overlap?(
    rows: Int32Array,
    damage: Float64Array,
    baseline: Int32Array
  ): number
  progression_edges?(
    offsets: Uint32Array,
    units: Uint32Array,
    damage: Float64Array
  ): Uint32Array
  season_trends?(
    rows: Float64Array,
    current: number,
    teams: number
  ): Float64Array
  roster_prefixes?(
    text: Uint8Array,
    ends: Uint32Array,
    owned: number
  ): Uint32Array
  roster_gaps?(
    indices: Uint32Array,
    damage: Float64Array,
    unitCount: number
  ): Float64Array
  planning_history?(
    rows: Float64Array,
    players: number,
    start: number,
    recent: number,
    now: number
  ): Float64Array
  optimizer_groups?(
    rows: Uint32Array,
    types: Uint32Array,
    cap: number
  ): Uint32Array
  optimizer_choices?(
    ends: Uint32Array,
    lineups: Uint32Array,
    damage: Float64Array,
    offsets: Uint32Array,
    units: Uint32Array,
    owned: Uint8Array,
    minimum: number,
    reuse: boolean
  ): Uint32Array
  roster_coverage?(
    text: Uint16Array,
    ends: Uint32Array,
    owned: number
  ): Uint8Array
  team_swaps?(offsets: Uint32Array, units: Uint32Array): Uint32Array
  upgrade_candidates?(damage: Float64Array, baseline: number): Uint32Array
  solve_raid_assignments_json(inputJson: string): string
  projection_tokens?(
    bounds: Float64Array,
    rows: Float64Array,
    players: number
  ): Float64Array
  replay_tokens?(
    offsets: Uint32Array,
    times: Float64Array,
    start: number | undefined,
    now: number
  ): Float64Array
  award_totals?(rows: Float64Array, players: number): Float64Array
  award_standings?(
    rows: Float64Array,
    stages: Float64Array,
    eligible: Uint8Array
  ): Float64Array
  history_attempts?(
    lengths: Uint32Array,
    references: Float64Array,
    battles: Float64Array
  ): Float64Array
  season_scores?(
    lengths: Uint32Array,
    rows: Float64Array,
    finishes: Float64Array
  ): Float64Array
  target_scores?(lengths: Uint32Array, rows: Float64Array): Float64Array
  saved_leaderboard?(lengths: Uint32Array, rows: Float64Array): Float64Array
  briefing_targets?(lengths: Uint32Array, rows: Float64Array): Float64Array
  historical_sweeps?(groups: Float64Array, finishes: Float64Array): Float64Array
  weekly_improvement?(
    rows: Float64Array,
    groups: number,
    weekAgo: number
  ): Uint8Array
  achievement_stats?(rows: Float64Array, seasons: number): Float64Array
  rotation_stats?(rows: Float64Array, slots: number): Float64Array
  token_performance?(
    rows: Float64Array,
    references: Float64Array,
    loops: number
  ): Float64Array
  aggregate_damage?(rows: Float64Array, groups: number): Float64Array
  boss_hourly?(rows: Float64Array): Float64Array
  boss_loops?(rows: Float64Array): Float64Array
  historical_performance?(rows: Float64Array): Float64Array
  lineup_groups?(rows: Float64Array): Float64Array
  lineup_rankings?(
    damage: Float64Array,
    references: Float64Array,
    minimum: number,
    gap: number
  ): Float64Array
  lineup_scores?(
    damage: Float64Array,
    references: Float64Array,
    minimum: number
  ): Float64Array
  guild_replay?(
    rows: Float64Array,
    players: number,
    start: number | undefined,
    now: number
  ): Float64Array
  herald_top?(rows: Float64Array, limit: number): Uint32Array
  projection_signals?(
    rows: Float64Array,
    start: number,
    end: number
  ): Float64Array
  candidate_fits?(rows: Float64Array, width: number): Float64Array
  unified_encounters?(
    overall: Float64Array,
    guild: Float64Array,
    specific: Float64Array,
    indices: Uint32Array,
    limits: Float64Array,
    options: Float64Array
  ): Float64Array
  solve_stages?(
    banks: Float64Array,
    stages: Float64Array,
    encounters: Float64Array,
    maxTokens: number,
    regenSeconds: number,
    perBoss: number
  ): Uint32Array
  replay_allocations?(
    banks: Float64Array,
    spends: Float64Array,
    maxTokens: number,
    regenMs: number,
    seasonLimit: number
  ): Uint32Array
  encounter_projections?(
    overall: Float64Array,
    guild: Float64Array,
    specific: Float64Array
  ): Float64Array
  encounter_reliability?(rows: Uint32Array, groups: number): Uint32Array
  recap_scores?(rows: Float64Array): Float64Array
  recap_targets?(rows: Float64Array, squads: Uint32Array): Float64Array
  recap_stages?(rows: Float64Array): Float64Array
  recap_activity?(rows: Float64Array): Float64Array
  war_activity?(rows: Float64Array, team: number): Float64Array
  atlas_rank?(
    sizes: Uint32Array,
    scores: Float64Array,
    limit: number
  ): Uint32Array
  atlas_best?(cells: Uint32Array, scores: Float64Array): Uint32Array
  atlas_cells?(
    cells: Uint32Array,
    scores: Float64Array,
    groups: number
  ): Uint32Array
  encounter_means?(
    overall: Float64Array,
    guild: Float64Array,
    specific: Float64Array
  ): Float64Array
  classify_players?(damage: Float64Array, players: number): Float64Array
  reserve_strong_tokens?(
    budgets: Float64Array,
    stageDamage: Float64Array,
    fraction: number
  ): Float64Array
  stage_encounter_token_budgets?(
    damage: Float64Array,
    remainingHp: Float64Array,
    officerTargets: Float64Array,
    minimum: number,
    pessimism: number,
    maxMultiplier: number
  ): Float64Array
  encounter_token_budget?(
    avgDamage: number,
    remainingHp: number,
    minimum: number,
    pessimism: number,
    maxMultiplier: number,
    officerTarget: number
  ): Float64Array
  stage_player_tokens?(
    rows: Float64Array,
    hard: boolean,
    elapsedSeconds: number,
    maxTokens: number,
    regenSeconds: number
  ): Float64Array
  tokens_at?(
    currentTokens: number,
    allocatedBefore: number,
    elapsedSeconds: number,
    maxTokens: number,
    regenSeconds: number
  ): number
}

type WasmModuleCandidate = SolverWasmModule & {
  default?: unknown
  init?: unknown
}

let cachedWasmModule: SolverWasmModule | null = null
let wasmInitPromise: Promise<boolean> | null = null
const inFlightSpecifiers = new Map<string, Promise<boolean>>()
let loaderEpoch = 0

function readProperty(target: Record<string, unknown>, key: string): unknown {
  try {
    return key in target ? target[key] : undefined
  } catch {
    return undefined
  }
}

function extractWasmModule(candidate: unknown): WasmModuleCandidate | null {
  if (!candidate || typeof candidate !== 'object') return null
  const record = candidate as Record<string, unknown>
  if (
    typeof readProperty(record, 'solve_raid_assignments_json') === 'function'
  ) {
    return record as unknown as WasmModuleCandidate
  }
  const defaultExport = readProperty(record, 'default')
  if (
    defaultExport &&
    typeof defaultExport === 'object' &&
    typeof readProperty(
      defaultExport as Record<string, unknown>,
      'solve_raid_assignments_json'
    ) === 'function'
  ) {
    return defaultExport as unknown as WasmModuleCandidate
  }
  return null
}

function getModuleInitializer(
  imported: unknown,
  mod: WasmModuleCandidate
): (() => unknown) | null {
  const modRecord = mod as unknown as Record<string, unknown>
  const modDefault = readProperty(modRecord, 'default')
  if (typeof modDefault === 'function') {
    return modDefault as () => unknown
  }
  const modInit = readProperty(modRecord, 'init')
  if (typeof modInit === 'function') {
    return modInit as () => unknown
  }
  if (imported && typeof imported === 'object') {
    const record = imported as Record<string, unknown>
    const importedDefault = readProperty(record, 'default')
    if (typeof importedDefault === 'function') {
      return importedDefault as () => unknown
    }
    const importedInit = readProperty(record, 'init')
    if (typeof importedInit === 'function') {
      return importedInit as () => unknown
    }
  }
  return null
}

function getCandidateSpecifiers(explicitPath?: string): string[] {
  if (explicitPath && explicitPath.trim().length > 0) {
    return [explicitPath.trim()]
  }

  const candidates: string[] = []
  try {
    if (typeof import.meta !== 'undefined' && import.meta.url) {
      // Resolve optional artifacts at runtime, outside bundlers' asset discovery.
      const base = import.meta.url
      candidates.push(new URL('../rust/pkg/solver_core.js', base).href)
      candidates.push(new URL('../wasm/solver_core.js', base).href)
    }
  } catch {
    // Ignore environments where import.meta.url is unavailable.
  }

  return candidates
}

/**
 * Explicitly register (or clear with `null`) a compiled WASM solver module.
 */
export function registerWasmSolver(mod: SolverWasmModule | null): void {
  loaderEpoch += 1
  cachedWasmModule = mod
  wasmInitPromise = null
  inFlightSpecifiers.clear()
}

/** Returns `true` when the Rust/WASM solver module is loaded and active. */
export function isWasmSolverLoaded(): boolean {
  return cachedWasmModule !== null
}

/**
 * Lazily load and initialize the compiled Rust/WASM `solver-core` bundle when
 * present. Supports both self-initializing bundles (`--target nodejs` /
 * `--target bundler`) and web-target bundles (`--target web`) whose default
 * initializer must be awaited before invoking exported functions.
 *
 * Returns `true` if WASM was loaded and initialized, or `false` if unavailable
 * (transparent fallback to the pure-TypeScript solver remains active).
 */
export async function initWasmSolver(
  moduleSpecifier?: string
): Promise<boolean> {
  const normalizedSpecifier = moduleSpecifier?.trim() || undefined

  if (cachedWasmModule !== null && !normalizedSpecifier) {
    return true
  }
  if (wasmInitPromise !== null && !normalizedSpecifier) {
    return wasmInitPromise
  }
  if (normalizedSpecifier) {
    const existing = inFlightSpecifiers.get(normalizedSpecifier)
    if (existing) {
      return existing
    }
  }

  const attemptEpoch = loaderEpoch
  const attempt = (async (): Promise<boolean> => {
    const candidates = getCandidateSpecifiers(normalizedSpecifier)
    for (const specifier of candidates) {
      try {
        const imported: unknown = await import(
          /* webpackIgnore: true */ /* turbopackIgnore: true */ specifier
        )
        const mod = extractWasmModule(imported)
        if (mod === null) {
          continue
        }
        const initializer = getModuleInitializer(imported, mod)
        if (initializer !== null) {
          await initializer()
        }
        if (attemptEpoch !== loaderEpoch) {
          return false
        }
        loaderEpoch += 1
        cachedWasmModule = mod
        if (normalizedSpecifier) {
          wasmInitPromise = null
        }
        return true
      } catch {
        // Artifact absent, unsupported in this runtime, or init failed; try next candidate.
      }
    }
    return false
  })()

  if (!normalizedSpecifier) {
    wasmInitPromise = attempt
  } else {
    inFlightSpecifiers.set(normalizedSpecifier, attempt)
    void attempt.finally(() => {
      if (inFlightSpecifiers.get(normalizedSpecifier) === attempt) {
        inFlightSpecifiers.delete(normalizedSpecifier)
      }
    })
  }

  return attempt
}

/** One row of damage per hard stage, in the same player order as the budgets. */
export function reserveStrongTokensWithWasm(
  budgets: readonly number[],
  stageDamage: readonly number[],
  fraction: number
): Float64Array | null {
  if (
    !cachedWasmModule ||
    !Number.isFinite(fraction) ||
    fraction < 0 ||
    fraction > 1 ||
    !budgets.length ||
    !stageDamage.length ||
    stageDamage.length % budgets.length !== 0 ||
    !budgets.every((n) => Number.isSafeInteger(n) && n >= 0) ||
    !stageDamage.every(Number.isFinite)
  )
    return null

  try {
    const result = cachedWasmModule.reserve_strong_tokens?.(
      Float64Array.from(budgets),
      Float64Array.from(stageDamage),
      fraction
    )
    if (!(result instanceof Float64Array) || result.length !== budgets.length)
      return null

    // Check the whole vector before the caller moves any tokens. Only the last
    // pick for an exhausted player can be smaller than their usual allotment.
    const stages = stageDamage.length / budgets.length
    const perStage = Math.ceil((budgets.length * fraction) / stages)
    let picks = 0
    let stillAvailable = 0
    for (const [i, total] of budgets.entries()) {
      const amount = result[i]!
      if (!Number.isSafeInteger(amount) || amount < 0 || amount > total)
        return null
      if (amount < total) stillAvailable++
      if (amount === 0) continue
      const step = Math.ceil(total * fraction)
      if (amount > step * stages || (amount < total && amount % step !== 0))
        return null
      picks += Math.ceil(amount / step)
    }
    // A player with tokens left was eligible in every stage.
    if (
      picks > perStage * stages ||
      picks < Math.min(perStage, stillAvailable) * stages
    )
      return null
    return result
  } catch {
    return null
  }
}

function validBudgetOptions(
  minimum: number,
  pessimism: number,
  maxMultiplier: number
) {
  return (
    Number.isSafeInteger(minimum) &&
    minimum >= 0 &&
    Number.isFinite(pessimism) &&
    pessimism > 0 &&
    Number.isSafeInteger(maxMultiplier) &&
    maxMultiplier >= 1
  )
}

function validEncounter(remainingHp: number, officerTarget: number | null) {
  return (
    Number.isFinite(remainingHp) &&
    remainingHp > 0 &&
    (officerTarget === null ||
      (Number.isFinite(officerTarget) && officerTarget > 0))
  )
}

const BUDGET_WIDTH = 5

/** Zero represents an absent officer target on the numeric WASM boundary. */
export function readEncounterBudget(
  result: unknown,
  minimum: number,
  maxMultiplier: number,
  officerTarget: number | null
) {
  if (
    !(result instanceof Float64Array) ||
    result.length !== BUDGET_WIDTH ||
    !result.every((value) => Number.isSafeInteger(value) && value >= 0)
  )
    return null

  const minTokens = result[0]!
  const requiredTokens = result[1]!
  const maxTokens = result[2]!
  const modelRequiredTokens = result[3]!
  const cap = result[4]!
  const limit = cap || Infinity
  if (
    cap !==
      (officerTarget === null ? 0 : Math.max(1, Math.trunc(officerTarget))) ||
    modelRequiredTokens < minimum ||
    minTokens !== Math.min(minimum, limit) ||
    requiredTokens !== Math.min(modelRequiredTokens, limit) ||
    maxTokens < requiredTokens ||
    maxTokens > Math.min(limit, modelRequiredTokens * maxMultiplier)
  )
    return null

  return {
    minTokens,
    requiredTokens,
    maxTokens,
    modelRequiredTokens,
    officerCap: cap || null
  }
}

/** One damage row per active encounter, in roster order. Reject a bad stage as a unit. */
export function stageEncounterTokenBudgetsWithWasm(
  rows: readonly {
    damage: readonly number[]
    remainingHp: number
    officerTarget: number | null
  }[],
  minimum: number,
  pessimism: number,
  maxMultiplier: number
) {
  try {
    const players = rows[0]?.damage.length
    if (
      !cachedWasmModule?.stage_encounter_token_budgets ||
      !players ||
      !validBudgetOptions(minimum, pessimism, maxMultiplier)
    )
      return null

    const damage = new Float64Array(rows.length * players)
    for (const [i, row] of rows.entries()) {
      if (
        !validEncounter(row.remainingHp, row.officerTarget) ||
        row.damage.length !== players ||
        !row.damage.every(Number.isFinite)
      )
        return null
      damage.set(row.damage, i * players)
    }
    const result = cachedWasmModule.stage_encounter_token_budgets(
      damage,
      Float64Array.from(rows, (row) => row.remainingHp),
      Float64Array.from(rows, (row) => row.officerTarget ?? 0),
      minimum,
      pessimism,
      maxMultiplier
    )
    if (
      !(result instanceof Float64Array) ||
      result.length !== rows.length * BUDGET_WIDTH
    )
      return null

    const budgets = []
    for (const [i, row] of rows.entries()) {
      const offset = i * BUDGET_WIDTH
      const budget = readEncounterBudget(
        result.subarray(offset, offset + BUDGET_WIDTH),
        minimum,
        maxMultiplier,
        row.officerTarget
      )
      if (!budget) return null
      budgets.push(budget)
    }
    return budgets
  } catch {
    return null
  }
}

export function encounterTokenBudgetWithWasm(
  avgDamage: number,
  remainingHp: number,
  minimum: number,
  pessimism: number,
  maxMultiplier: number,
  officerTarget: number | null
) {
  if (
    !cachedWasmModule ||
    !Number.isFinite(avgDamage) ||
    avgDamage < 0 ||
    !validBudgetOptions(minimum, pessimism, maxMultiplier) ||
    !validEncounter(remainingHp, officerTarget)
  )
    return null

  try {
    const result = cachedWasmModule.encounter_token_budget?.(
      avgDamage,
      remainingHp,
      minimum,
      pessimism,
      maxMultiplier,
      officerTarget ?? 0
    )
    return readEncounterBudget(result, minimum, maxMultiplier, officerTarget)
  } catch {
    return null
  }
}

/** Pack roster rows lazily so older bundles keep the scalar path. */
export function stagePlayerTokensWithWasm(
  pack: () => Float64Array,
  hard: boolean,
  elapsedSeconds: number,
  maxTokens: number,
  regenSeconds: number
): Float64Array | null {
  try {
    if (
      !cachedWasmModule?.stage_player_tokens ||
      !Number.isFinite(elapsedSeconds) ||
      !Number.isFinite(maxTokens) ||
      maxTokens < 0 ||
      !Number.isFinite(regenSeconds) ||
      regenSeconds <= 0
    )
      return null
    const rows = pack()
    if (rows.length % 4 || !rows.every(Number.isFinite)) return null
    for (let i = 0; i < rows.length; i += 4) {
      if (rows[i + 2]! < 0 || rows[i + 3]! < 0) return null
    }
    const result = cachedWasmModule.stage_player_tokens(
      rows,
      hard,
      elapsedSeconds,
      maxTokens,
      regenSeconds
    )
    if (!(result instanceof Float64Array) || result.length !== rows.length / 4)
      return null
    const accrued = Math.floor(Math.max(0, elapsedSeconds) / regenSeconds)
    for (let i = 0; i < result.length; i++) {
      const value = result[i]!
      const budget = rows[4 * i]! + (hard ? rows[4 * i + 1]! : 0)
      const bank = rows[4 * i + 2]! - rows[4 * i + 3]! + accrued
      if (
        !Number.isFinite(value) ||
        value < 0 ||
        value > maxTokens ||
        value > Math.max(0, budget) ||
        value > Math.max(0, bank)
      )
        return null
    }
    return result
  } catch {
    return null
  }
}

/** Use only an already loaded export. Older bundles solve assignments only. */
export function tokensAtWithWasm(
  currentTokens: number,
  allocatedBefore: number,
  elapsedSeconds: number,
  maxTokens: number,
  regenSeconds: number
): number | null {
  if (
    cachedWasmModule === null ||
    !Number.isFinite(currentTokens) ||
    !Number.isFinite(allocatedBefore) ||
    !Number.isFinite(elapsedSeconds) ||
    !Number.isFinite(maxTokens) ||
    !Number.isFinite(regenSeconds) ||
    currentTokens < 0 ||
    allocatedBefore < 0 ||
    maxTokens < 0 ||
    regenSeconds <= 0
  ) {
    return null
  }
  try {
    const result = cachedWasmModule.tokens_at?.(
      currentTokens,
      allocatedBefore,
      elapsedSeconds,
      maxTokens,
      regenSeconds
    )
    return typeof result === 'number' && result >= 0 && result <= maxTokens
      ? result
      : null
  } catch {
    return null
  }
}

/**
 * Execute the loaded WASM solver synchronously when available.
 * Returns `null` when WASM is not loaded or if invocation fails so callers
 * fall back transparently to the pure-TypeScript solver.
 */
export function solveAssignmentsWithWasm(
  inputs: SolverInputs
): SolverResult | null {
  if (cachedWasmModule === null) {
    return null
  }
  try {
    const outputJson = cachedWasmModule.solve_raid_assignments_json(
      JSON.stringify(inputs)
    )
    const parsed: unknown = JSON.parse(outputJson)
    if (
      parsed &&
      typeof parsed === 'object' &&
      Array.isArray((parsed as SolverResult).assignments) &&
      typeof (parsed as SolverResult).totalTokensAssigned === 'number' &&
      typeof (parsed as SolverResult).totalScore === 'number' &&
      typeof (parsed as SolverResult).coverage === 'object' &&
      (parsed as SolverResult).coverage !== null &&
      !Array.isArray((parsed as SolverResult).coverage)
    ) {
      return parsed as SolverResult
    }
    return null
  } catch {
    return null
  }
}

/** Probe before allocating planner buffers. Older bundles omit these exports. */
export function plannerBatch<
  K extends
    | 'aggregate_damage'
    | 'as_of_encounters'
    | 'player_history'
    | 'saved_history'
    | 'saved_stage_medians'
    | 'boss_actuals'
    | 'target_token_history'
    | 'guild_token_performance'
    | 'season_events'
    | 'spend_windows'
    | 'boss_hourly'
    | 'boss_loops'
    | 'historical_performance'
    | 'lineup_groups'
    | 'lineup_scores'
    | 'lineup_rankings'
    | 'guild_replay'
    | 'herald_top'
    | 'encounter_means'
    | 'encounter_reliability'
    | 'atlas_cells'
    | 'recap_scores'
    | 'recap_targets'
    | 'recap_stages'
    | 'recap_activity'
    | 'war_activity'
    | 'atlas_rank'
    | 'atlas_best'
    | 'encounter_projections'
    | 'unified_encounters'
    | 'solve_stages'
    | 'replay_allocations'
    | 'projection_signals'
    | 'candidate_fits'
    | 'roster_summaries'
    | 'roster_scenarios'
    | 'season_trace'
    | 'hourly_activity'
    | 'guild_sessions'
    | 'roster_projection'
    | 'historical_sweeps'
    | 'history_attempts'
    | 'season_scores'
    | 'target_scores'
    | 'saved_leaderboard'
    | 'briefing_targets'
    | 'award_totals'
    | 'award_standings'
    | 'achievement_stats'
    | 'weekly_improvement'
    | 'rotation_stats'
    | 'token_performance'
    | 'classify_players'
    | 'projection_tokens'
    | 'replay_tokens'
    | 'season_economy'
    | 'team_swaps'
    | 'upgrade_candidates'
    | 'roster_coverage'
    | 'roster_gaps'
    | 'optimizer_choices'
    | 'planning_history'
    | 'optimizer_groups'
    | 'roster_prefixes'
    | 'season_trends'
    | 'lineup_missing'
    | 'lineup_summary'
    | 'roster_samples'
    | 'officer_choices'
    | 'war_ranking'
    | 'war_zone_captures'
    | 'war_battle_ranking'
    | 'playbook_capabilities'
    | 'member_gaps'
    | 'war_team'
    | 'seasonal_replays'
    | 'seasonal_battle_metrics'
    | 'investment_scores'
    | 'investment_top'
    | 'progression_strength'
    | 'progression_choices'
    | 'progression_scores'
    | 'progression_paths'
    | 'progression_overlap'
    | 'progression_edges'
>(name: K): NonNullable<SolverWasmModule[K]> | null {
  try {
    const batch = cachedWasmModule?.[name]
    return typeof batch === 'function' ? batch : null
  } catch {
    return null
  }
}

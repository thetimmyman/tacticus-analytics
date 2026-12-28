import type { SolverInputs, SolverResult } from './solver.ts'

export interface SolverWasmModule {
  solve_raid_assignments_json(inputJson: string): string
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

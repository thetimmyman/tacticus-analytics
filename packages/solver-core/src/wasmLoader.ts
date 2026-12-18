import type { SolverInputs, SolverResult } from './solver.ts'

export interface SolverWasmModule {
  solve_raid_assignments_json(inputJson: string): string
}

let cachedWasmModule: SolverWasmModule | null = null
let wasmInitPromise: Promise<boolean> | null = null

function extractWasmModule(candidate: unknown): SolverWasmModule | null {
  if (!candidate || typeof candidate !== 'object') return null
  const record = candidate as Record<string, unknown>
  if (typeof record.solve_raid_assignments_json === 'function') {
    return record as unknown as SolverWasmModule
  }
  const defaultExport = record.default
  if (
    defaultExport &&
    typeof defaultExport === 'object' &&
    typeof (defaultExport as Record<string, unknown>)
      .solve_raid_assignments_json === 'function'
  ) {
    return defaultExport as unknown as SolverWasmModule
  }
  return null
}

function getEnvWasmPath(): string | undefined {
  if (typeof process === 'undefined' || !process.env) return undefined
  const value = process.env.SOLVER_CORE_WASM_PATH
  return typeof value === 'string' && value.trim().length > 0
    ? value.trim()
    : undefined
}

function getCandidateSpecifiers(explicitPath?: string): string[] {
  if (explicitPath && explicitPath.trim().length > 0) {
    return [explicitPath.trim()]
  }

  const candidates: string[] = []
  const envPath = getEnvWasmPath()
  if (envPath) {
    candidates.push(envPath)
  }

  try {
    if (typeof import.meta !== 'undefined' && import.meta.url) {
      candidates.push(
        new URL('../rust/pkg/solver_core.js', import.meta.url).href
      )
      candidates.push(new URL('../wasm/solver_core.js', import.meta.url).href)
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
  cachedWasmModule = mod
  wasmInitPromise = null
}

/** Returns `true` when the Rust/WASM solver module is loaded and active. */
export function isWasmSolverLoaded(): boolean {
  return cachedWasmModule !== null
}

/**
 * Lazily load the compiled Rust/WASM `solver-core` bundle when present.
 * Returns `true` if WASM was loaded, or `false` if unavailable (transparent
 * fallback to the pure-TypeScript solver remains active).
 */
export async function initWasmSolver(
  moduleSpecifier?: string
): Promise<boolean> {
  if (cachedWasmModule !== null && !moduleSpecifier) {
    return true
  }
  if (wasmInitPromise !== null && !moduleSpecifier) {
    return wasmInitPromise
  }

  const attempt = (async (): Promise<boolean> => {
    const candidates = getCandidateSpecifiers(moduleSpecifier)
    for (const specifier of candidates) {
      try {
        const imported: unknown = await import(
          /* webpackIgnore: true */ specifier
        )
        const mod = extractWasmModule(imported)
        if (mod !== null) {
          cachedWasmModule = mod
          return true
        }
      } catch {
        // Artifact absent or unsupported in this runtime; try next candidate.
      }
    }
    return false
  })()

  if (!moduleSpecifier) {
    wasmInitPromise = attempt
  }

  return attempt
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
      (parsed as SolverResult).coverage !== null
    ) {
      return parsed as SolverResult
    }
    return null
  } catch {
    return null
  }
}

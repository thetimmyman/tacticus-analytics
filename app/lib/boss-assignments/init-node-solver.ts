import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import {
  initWasmSolver,
  isWasmSolverLoaded
} from '../../../packages/solver-core/src/wasmLoader.ts'

let initialization: Promise<boolean> | undefined

async function loadNodeSolver(): Promise<boolean> {
  try {
    // Next runs at the app root. The generated bundle lives outside its chunks.
    const bundlePath = resolve(
      process.cwd(),
      'packages/solver-core/rust/pkg/solver_core.js'
    )
    return await initWasmSolver(pathToFileURL(bundlePath).href)
  } catch {
    return false
  }
}

export function initNodeSolver(): Promise<boolean> {
  if (isWasmSolverLoaded()) return Promise.resolve(true)
  return (initialization ??= loadNodeSolver())
}

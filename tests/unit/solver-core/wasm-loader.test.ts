import { spawnSync } from 'node:child_process'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { afterAll, afterEach, describe, expect, it, vi } from 'vitest'
import {
  initWasmSolver,
  isWasmSolverLoaded,
  registerWasmSolver,
  solveAssignments,
  solveAssignmentsWithWasm,
  type SolverInputs
} from '@tacticus/solver-core'
import { plannerBatch } from '@tacticus/solver-core/wasmLoader'
import { solveAssignments as solveAssignmentsTs } from '@/packages/solver-core/src/solver'

const parityScriptPath = resolve(
  __dirname,
  '../../../packages/solver-core/scripts/wasm-parity.mjs'
)
const tsSolverUrl = pathToFileURL(
  resolve(__dirname, '../../../packages/solver-core/src/solver.ts')
).href

const tempDir = mkdtempSync(join(tmpdir(), 'solver-core-wasm-loader-test-'))
let fixtureCounter = 0

afterAll(() => {
  rmSync(tempDir, { recursive: true, force: true })
})

function writeFixtureModule(ext: 'mjs' | 'cjs', source: string): string {
  fixtureCounter += 1
  const filePath = join(tempDir, `fixture-${fixtureCounter}.${ext}`)
  writeFileSync(filePath, source, 'utf8')
  return filePath
}

const sampleInputs: SolverInputs = {
  players: [
    { id: 'p1', name: 'Alice', maxTokens: 3 },
    { id: 'p2', name: 'Bob', maxTokens: 3 }
  ],
  bosses: [
    {
      id: 'b1',
      name: 'Boss One',
      level: 'L1',
      isPrime: true,
      requiredTokens: 4,
      minTokens: 2,
      maxTokens: 6,
      priorityRank: 1,
      maxTokensPerPlayer: 3
    }
  ],
  scores: {
    p1: { b1: 120 },
    p2: { b1: 80 }
  }
}

describe('solver-core WASM loader', () => {
  it('loads optional optimizer grouping and clears it on replacement', () => {
    const solve_raid_assignments_json = () => '{}'
    const optimizer_groups = vi.fn(() => Uint32Array.of(1, 0))
    registerWasmSolver({ solve_raid_assignments_json, optimizer_groups })
    expect(plannerBatch('optimizer_groups')).toBe(optimizer_groups)
    registerWasmSolver({ solve_raid_assignments_json })
    expect(plannerBatch('optimizer_groups')).toBeNull()
  })
  afterEach(() => {
    registerWasmSolver(null)
    vi.resetModules()
  })

  it('falls back transparently to the pure-TS solver when WASM is not loaded', () => {
    expect(isWasmSolverLoaded()).toBe(false)
    expect(solveAssignments(sampleInputs)).toEqual(
      solveAssignmentsTs(sampleInputs)
    )
  })

  it('delegates to a registered WASM solver module when present', () => {
    const expected = solveAssignmentsTs(sampleInputs)
    const mockFn = vi.fn((inputJson: string) => {
      expect(JSON.parse(inputJson)).toEqual(sampleInputs)
      return JSON.stringify(expected)
    })

    registerWasmSolver({ solve_raid_assignments_json: mockFn })
    expect(isWasmSolverLoaded()).toBe(true)
    expect(plannerBatch('target_scores')).toBeNull()
    expect(plannerBatch('saved_leaderboard')).toBeNull()
    expect(plannerBatch('award_standings')).toBeNull()
    expect(plannerBatch('briefing_targets')).toBeNull()
    expect(plannerBatch('season_scores')).toBeNull()
    expect(plannerBatch('history_attempts')).toBeNull()
    expect(plannerBatch('member_gaps')).toBeNull()
    expect(plannerBatch('encounter_reliability')).toBeNull()
    expect(plannerBatch('atlas_cells')).toBeNull()
    expect(plannerBatch('war_activity')).toBeNull()
    expect(plannerBatch('war_zone_captures')).toBeNull()
    expect(plannerBatch('saved_stage_medians')).toBeNull()
    expect(plannerBatch('boss_actuals')).toBeNull()
    expect(plannerBatch('target_token_history')).toBeNull()
    expect(plannerBatch('guild_token_performance')).toBeNull()
    expect(plannerBatch('as_of_encounters')).toBeNull()
    expect(plannerBatch('seasonal_battle_metrics')).toBeNull()
    expect(plannerBatch('roster_scenarios')).toBeNull()
    expect(plannerBatch('solve_stages')).toBeNull()
    expect(plannerBatch('replay_allocations')).toBeNull()
    expect(plannerBatch('recap_scores')).toBeNull()
    expect(plannerBatch('recap_targets')).toBeNull()
    expect(plannerBatch('recap_stages')).toBeNull()
    expect(plannerBatch('recap_activity')).toBeNull()
    expect(plannerBatch('atlas_rank')).toBeNull()
    expect(plannerBatch('atlas_best')).toBeNull()
    expect(plannerBatch('guild_sessions')).toBeNull()

    const result = solveAssignments(sampleInputs)
    expect(mockFn).toHaveBeenCalledTimes(1)
    expect(result).toEqual(expected)
  })

  it('falls back to pure-TS if the WASM solver throws or returns invalid JSON', () => {
    registerWasmSolver({
      solve_raid_assignments_json: () => {
        throw new Error('simulated wasm trap')
      }
    })
    expect(solveAssignments(sampleInputs)).toEqual(
      solveAssignmentsTs(sampleInputs)
    )

    registerWasmSolver({
      solve_raid_assignments_json: () => '{"unexpected":true}'
    })
    expect(solveAssignments(sampleInputs)).toEqual(
      solveAssignmentsTs(sampleInputs)
    )
  })

  it('returns false without throwing when initWasmSolver cannot find an artifact', async () => {
    const loaded = await initWasmSolver(
      '/nonexistent/path/to/solver_core_missing.js'
    )
    expect(loaded).toBe(false)
    expect(isWasmSolverLoaded()).toBe(false)
    expect(solveAssignments(sampleInputs)).toEqual(
      solveAssignmentsTs(sampleInputs)
    )
  })

  it('awaits the default async initializer for web-target WASM modules before marking loaded', async () => {
    const expected = solveAssignmentsTs(sampleInputs)
    const expectedWithMarker = {
      ...expected,
      assignments: expected.assignments.map((entry) => ({
        ...entry,
        reasoning: 'web-wasm'
      }))
    }

    let initialized = false
    let loadedDuringInit: boolean | null = null
    const rawAbiSpy = vi.fn(() => {
      throw new Error('raw WASM ABI export must not replace JS wrapper')
    })
    const initSpy = vi.fn(async () => {
      loadedDuringInit = isWasmSolverLoaded()
      await Promise.resolve()
      initialized = true
      return { solve_raid_assignments_json: rawAbiSpy }
    })
    const solveSpy = vi.fn(() => {
      if (!initialized) {
        throw new Error('WASM module not initialized')
      }
      return JSON.stringify(expectedWithMarker)
    })

    const spec = 'virtual:wasm-web-target-ok'
    vi.doMock(spec, () => ({
      default: initSpy,
      solve_raid_assignments_json: solveSpy
    }))

    const loaded = await initWasmSolver(spec)
    expect(loaded).toBe(true)
    expect(loadedDuringInit).toBe(false)
    expect(initSpy).toHaveBeenCalledTimes(1)
    expect(isWasmSolverLoaded()).toBe(true)
    expect(solveAssignmentsWithWasm(sampleInputs)).toEqual(expectedWithMarker)
    expect(solveAssignments(sampleInputs)).toEqual(expectedWithMarker)
    expect(solveSpy).toHaveBeenCalledTimes(2)
    expect(rawAbiSpy).not.toHaveBeenCalled()
  })

  it('deduplicates concurrent initWasmSolver calls for the same web-target specifier', async () => {
    const expected = solveAssignmentsTs(sampleInputs)
    let resolveInit!: () => void
    let ready = false
    const initSpy = vi.fn(
      () =>
        new Promise<void>((resolve) => {
          resolveInit = () => {
            ready = true
            resolve()
          }
        })
    )
    const spec = 'virtual:wasm-concurrent-web-init'
    vi.doMock(spec, () => ({
      default: initSpy,
      solve_raid_assignments_json: () => {
        if (!ready) throw new Error('not initialized')
        return JSON.stringify(expected)
      }
    }))

    const first = initWasmSolver(spec)
    const second = initWasmSolver(spec)

    await vi.waitFor(() => {
      expect(resolveInit).toBeDefined()
    })
    expect(isWasmSolverLoaded()).toBe(false)
    resolveInit()

    await expect(Promise.all([first, second])).resolves.toEqual([true, true])
    expect(initSpy).toHaveBeenCalledTimes(1)
    expect(isWasmSolverLoaded()).toBe(true)
    expect(solveAssignmentsWithWasm(sampleInputs)).toEqual(expected)
  })

  it('calls only default when a module exports both default and named init functions', async () => {
    const expected = solveAssignmentsTs(sampleInputs)
    let ready = false
    const defaultInit = vi.fn(async () => {
      await Promise.resolve()
      ready = true
    })
    const namedInit = vi.fn(async () => {
      throw new Error('named init must not run when default initializer exists')
    })
    const spec = 'virtual:wasm-both-default-and-init'
    vi.doMock(spec, () => ({
      default: defaultInit,
      init: namedInit,
      solve_raid_assignments_json: () => {
        if (!ready) throw new Error('not initialized')
        return JSON.stringify(expected)
      }
    }))

    expect(await initWasmSolver(spec)).toBe(true)
    expect(defaultInit).toHaveBeenCalledTimes(1)
    expect(namedInit).not.toHaveBeenCalled()
    expect(solveAssignmentsWithWasm(sampleInputs)).toEqual(expected)
  })

  it('returns false and stays unloaded when a web-target default initializer rejects', async () => {
    const initSpy = vi.fn(async () => {
      await Promise.resolve()
      throw new Error('simulated wasm fetch failure')
    })
    const spec = 'virtual:wasm-web-target-reject'
    vi.doMock(spec, () => ({
      default: initSpy,
      solve_raid_assignments_json: () => {
        throw new Error('WASM module not initialized')
      }
    }))

    const loaded = await initWasmSolver(spec)
    expect(initSpy).toHaveBeenCalledTimes(1)
    expect(loaded).toBe(false)
    expect(isWasmSolverLoaded()).toBe(false)
    expect(solveAssignmentsWithWasm(sampleInputs)).toBeNull()
    expect(solveAssignments(sampleInputs)).toEqual(
      solveAssignmentsTs(sampleInputs)
    )
  })

  it('returns false and stays unloaded when a web-target default initializer throws synchronously', async () => {
    const initSpy = vi.fn(() => {
      throw new Error('simulated synchronous init failure')
    })
    const spec = 'virtual:wasm-web-target-sync-throw'
    vi.doMock(spec, () => ({
      default: initSpy,
      solve_raid_assignments_json: () => {
        throw new Error('WASM module not initialized')
      }
    }))

    const loaded = await initWasmSolver(spec)
    expect(initSpy).toHaveBeenCalledTimes(1)
    expect(loaded).toBe(false)
    expect(isWasmSolverLoaded()).toBe(false)
    expect(solveAssignmentsWithWasm(sampleInputs)).toBeNull()
  })

  it('supports synchronous default initializers and named init initializers', async () => {
    const expected = solveAssignmentsTs(sampleInputs)

    let syncReady = false
    const syncSpec = 'virtual:wasm-sync-default-init'
    vi.doMock(syncSpec, () => ({
      default: () => {
        syncReady = true
      },
      solve_raid_assignments_json: () => {
        if (!syncReady) throw new Error('not initialized')
        return JSON.stringify(expected)
      }
    }))

    expect(await initWasmSolver(syncSpec)).toBe(true)
    expect(isWasmSolverLoaded()).toBe(true)
    expect(solveAssignmentsWithWasm(sampleInputs)).toEqual(expected)

    registerWasmSolver(null)

    let namedReady = false
    const namedSpec = 'virtual:wasm-named-init'
    vi.doMock(namedSpec, () => ({
      init: async () => {
        await Promise.resolve()
        namedReady = true
      },
      solve_raid_assignments_json: () => {
        if (!namedReady) throw new Error('not initialized')
        return JSON.stringify(expected)
      }
    }))

    expect(await initWasmSolver(namedSpec)).toBe(true)
    expect(isWasmSolverLoaded()).toBe(true)
    expect(solveAssignmentsWithWasm(sampleInputs)).toEqual(expected)
  })

  it('preserves support for self-initializing Node.js CJS namespace bundles', async () => {
    const expected = solveAssignmentsTs(sampleInputs)
    const solveSpy = vi.fn(() => JSON.stringify(expected))
    const defaultOnlySpec = 'virtual:wasm-cjs-namespace'
    vi.doMock(defaultOnlySpec, () => ({
      default: {
        solve_raid_assignments_json: solveSpy
      }
    }))

    const loaded = await initWasmSolver(defaultOnlySpec)
    expect(loaded).toBe(true)
    expect(isWasmSolverLoaded()).toBe(true)
    expect(solveAssignmentsWithWasm(sampleInputs)).toEqual(expected)
    expect(solveSpy).toHaveBeenCalledTimes(1)

    registerWasmSolver(null)

    const dualExportSpec = 'virtual:wasm-cjs-dual-export'
    const dualSpy = vi.fn(() => JSON.stringify(expected))
    vi.doMock(dualExportSpec, () => ({
      default: {
        solve_raid_assignments_json: dualSpy
      },
      solve_raid_assignments_json: dualSpy
    }))

    expect(await initWasmSolver(dualExportSpec)).toBe(true)
    expect(isWasmSolverLoaded()).toBe(true)
    expect(solveAssignmentsWithWasm(sampleInputs)).toEqual(expected)
    expect(dualSpy).toHaveBeenCalledTimes(1)
  })

  it('does not register a stale module if registerWasmSolver(null) clears during async init', async () => {
    const expected = solveAssignmentsTs(sampleInputs)
    let resolveInit!: () => void
    let ready = false
    const spec = 'virtual:wasm-slow-web-init'
    vi.doMock(spec, () => ({
      default: () =>
        new Promise<void>((resolve) => {
          resolveInit = () => {
            ready = true
            resolve()
          }
        }),
      solve_raid_assignments_json: () => {
        if (!ready) throw new Error('not initialized')
        return JSON.stringify(expected)
      }
    }))

    const pendingInit = initWasmSolver(spec)
    // Wait until dynamic import has resolved and default() has been invoked
    await vi.waitFor(() => {
      expect(resolveInit).toBeDefined()
    })
    registerWasmSolver(null)
    resolveInit()

    const loaded = await pendingInit
    expect(loaded).toBe(false)
    expect(isWasmSolverLoaded()).toBe(false)
    expect(solveAssignmentsWithWasm(sampleInputs)).toBeNull()
  })
})

describe('solver-core WASM parity script', () => {
  const calculator = resolve(
    __dirname,
    '../../../app/lib/calculations/token-calculation.ts'
  )
  const weeklyExport = `function weekly_improvement(rows, groups, cutoff) {
    const buckets = Array.from({length:groups}, () => [[],[]])
    for(let i=0;i<rows.length;i+=3)
      buckets[rows[i]][Number(rows[i+1]>=cutoff)].push(rows[i+2])
    const avg = hits => hits.reduce((a,b)=>a+b,0)/hits.length
    return Uint8Array.from(buckets, ([prior,recent]) =>
      Number(prior.length>=2 && recent.length>=2 && avg(recent)>avg(prior)*1.05))
  }`
  const achievementExport = `function achievement_stats(rows, seasons) {
    const hits = Array.from({length:rows.length/6}, (_,i)=>rows.slice(i*6,i*6+6))
    const groups = Array.from({length:seasons}, (_,i)=>hits.filter(r=>r[0]===i+1))
    const sum = data => data.reduce((total,r)=>total+r[2],0)
    const days = data => new Set(data.map(r=>r[1]).filter(Number.isFinite)).size
    const kills = data => data.filter(r=>r[3]===0)
    const flagged = (data,flag) => data.filter(r=>r[5]&flag)
    const best = data => Math.max(0,...data.map(r=>r[2]))
    const peak = f => Math.max(0,...groups.map(f))
    const battles = flagged(hits,1), bombs = flagged(hits,2), finishes = kills(hits)
    return Float64Array.of(
      battles.length,bombs.length,sum(hits),best(battles),best(bombs),
      peak(sum),peak(g=>g.length),finishes.length,flagged(finishes,4).length,
      flagged(finishes,8).length,peak(g=>kills(g).length),
      finishes.filter(r=>r[4]>0 && r[2]>=r[4]).length,
      hits.filter(r=>r[4]>0 && r[3]>0 && r[3]/r[4]<=0.05).length,
      days(hits),peak(days),flagged(hits,16).length)
  }`
  const rotationExport = `function rotation_stats(rows, slots) {
    const out = new Float64Array(slots * 4)
    for (let slot = 0; slot < slots; slot++) {
      const loops = new Map()
      for (let i = 0; i < rows.length; i += 6) {
        if (rows[i] !== slot) continue
        out[slot*4] += rows[i+3]
        const loop = rows[i+1]
        if (!loops.has(loop)) loops.set(loop, [])
        loops.get(loop).push(rows.slice(i,i+6))
      }
      const latest = Math.max(...loops.keys())
      for (const loop of [...loops.keys()].sort((a,b)=>a-b)) {
        const hits = loops.get(loop).sort((a,b)=>a[2]-b[2])
        const hp = hits.at(-1)[4]
        const max = hits.find(row=>Number.isFinite(row[5]))?.[5]
        if (Number.isNaN(hp) ? hits.reduce((sum,row)=>sum+row[3],0)>=max : hp<=0) {
          out[slot*4+1] += hits.length
          out[slot*4+2]++
          if (loop < latest) out[slot*4+3] = hits.length
        }
      }
    }
    return out
  }`
  const performanceReference = resolve(
    __dirname,
    '../../../app/lib/boss-assignments/token-performance-fallback.ts'
  )
  const guildReference = resolve(
    __dirname,
    '../../../packages/solver-core/scripts/guild-parity.mjs'
  )
  const rosterReference = resolve(
    __dirname,
    '../../../packages/solver-core/scripts/roster-parity.mjs'
  )
  const economyReference = resolve(
    __dirname,
    '../../../packages/solver-core/scripts/economy-reference.mjs'
  )
  const awardExport = `function award_totals(rows, players) {
    const out = new Float64Array(players * 5)
    for (let i=0; i<rows.length; i+=3) {
      const j=rows[i]*5, hit=rows[i+1], max=rows[i+2]
      if (hit<=0) out[j+4]++
      else if (hit<max) out[j+2]++
      else {out[j]+=hit; out[j+1]++; if (max) out[j+3]++}
    }
    return out
  }`
  const sweepExport = `function historical_sweeps(groups, hits) {
    const result = []
    let offset = 0
    for (let i=0; i<groups.length; i+=5) {
      const [total,count,cluster,guild,n] = groups.slice(i,i+5)
      const slice = hits.slice(offset,offset+n)
      offset += n
      for (const ref of [cluster,guild]) {
        const accepted = slice.filter(d=>ref>0 && d>=ref && d>=total/Math.max(count,1))
        result.push(total+accepted.reduce((a,b)=>a+b,0),count+accepted.length)
      }
    }
    return Float64Array.from(result)
  }`
  const scoreExports = `
function award_standings(rows, stages, eligible) {
  if (stages.length !== rows.length / 3 * 5) return new Float64Array()
  const totals = award_totals(rows, eligible.length)
  const out = new Float64Array(totals.length + 150)
  out.set(totals)
  const [level] = stages
  for (let prior=0; prior<level; prior++) out[totals.length+prior*15] = -1
  const player = eligible.indexOf(1)+1
  const sum = rows[1]+rows[7]
  const avg = sum/2
  out.set([1,player,avg,0,0,0,0,player,sum,0,0,player,avg,player,Math.max(rows[1],rows[7])], totals.length+level*15)
  return out
}
function saved_leaderboard(lengths, rows) {
  if (lengths.reduce((sum,n) => sum + n, 0) * 4 !== rows.length) return new Float64Array()
  const out = new Float64Array(lengths.length * 13)
  let offset = 0
  for (const [i,n] of lengths.entries()) {
    const tiers = new Map()
    let weight = 0
    const start = i * 13
    for (let j=0; j<n; j++) {
      const [tokens,tier,score,expected] = rows.slice(offset,offset+4)
      offset+=4
      if (!tokens) continue
      out[start]++
      out[start+2]+=tokens
      tiers.set(tier,(tiers.get(tier) ?? 0)+1)
      if (!Number.isFinite(score)) continue
      out[start+1]++
      out[start+3]+=expected
      out[start+4]+=tokens*score
      weight+=tokens
    }
    if (weight) out[start+4]/=weight
    out.set([...tiers].flat(),start+5)
  }
  return out
}
function target_scores(lengths, rows) {
  let offset = 0
  const result = []
  for (const length of lengths) {
    let tokens = 0, weighted = 0
    for (let i = 0; i < length; i++) {
      const count = rows[offset++]
      tokens += count
      weighted += count * rows[offset++]
    }
    result.push(tokens, tokens ? weighted / tokens : 0)
  }
  return Float64Array.from(result)
}
function briefing_targets(lengths, rows) {
  let offset = 0
  const result = []
  for (const length of lengths) {
    let tokens = 0, weighted = 0, low = Infinity, high = -Infinity, worst = -1, best = -1
    for (let i = 0; i < length; i++) {
      const weight = rows[offset++], score = rows[offset++]
      if (Number.isNaN(score)) continue
      tokens += weight
      weighted += weight * score
      if (score < low) { low = score; worst = i }
      if (score > high) { high = score; best = i }
    }
    result.push(tokens, tokens ? weighted / tokens : 0, worst, best)
  }
  return Float64Array.from(result)
}
function history_attempts(lengths, refs, battles) {
  const totals = new Float64Array(refs.length / 3 * 2)
  const sweeps = Array.from({length:refs.length / 3}, () => [])
  for (let i=0;i<battles.length;i+=4) {
    for (const slot of battles.slice(i,i+2)) {
      if (slot < 0) continue
      if (battles[i+3]) sweeps[slot].push(battles[i+2])
      else { totals[2*slot]+=battles[i+2]; totals[2*slot+1]++ }
    }
  }
  const rows=[], hits=[]
  for (let i=0;i<refs.length;i+=3) {
    const slot=refs[i]
    rows.push(totals[2*slot],totals[2*slot+1],refs[i+1],refs[i+2],sweeps[slot].length)
    hits.push(...sweeps[slot])
  }
  return Float64Array.of(...totals,...season_scores(lengths,rows,hits))
}
function season_scores(lengths, rows, finishes) {
  const adjusted = historical_sweeps(rows, finishes)
  const result = []
  let start = 0
  for (const length of lengths) {
    let hits = 0, weighted = 0
    for (let i = start; i < start + length; i++) {
      const reference = rows[5*i+2], count = adjusted[4*i+1]
      if (reference > 0 && count > 0) {
        hits += count
        weighted += (adjusted[4*i] / count / reference - 1) * count
      }
    }
    result.push(hits, hits ? weighted * 100 / hits : 0,
      ...adjusted.slice(4*start, 4*(start+length)))
    start += length
  }
  return Float64Array.from(result)
}
function recap_activity(rows) {
  if (rows.length !== 24) return new Float64Array()
  return Float64Array.of(1,7,1,7,1,7,0,1,6,1,6,1)
}
function recap_stages(rows) {
  if (rows.length !== 10) return new Float64Array()
  return Float64Array.of(2,3.5,1,7,1,-1,1,0)
}
function recap_scores(rows) {
  if (rows.length !== 19) return new Float64Array()
  return Float64Array.of(100,100,3,400,200,3,400,1,0,-1,0,0,0,0,1,0,0,0,0)
}
function recap_targets(rows, squads) {
  if (rows.length !== 16 || squads.length !== 4 || squads[3] > 4) return new Float64Array()
  return Float64Array.of(60,50,2,120,70,2,120,1,0,-1,0,0,120,70,1,2,0,2,
    70,0,1,70,70,0,0,70,70,1,1,0)
}
function saved_stage_medians(rows, season) {
  if (rows.length !== 40 || season !== 3) return new Float64Array()
  return Float64Array.of(10, 0, 1.5, 2, 6, 3, 1)
}
function boss_actuals(rows, hp) {
  if (rows.length !== 25 || hp.length !== 2) return new Float64Array()
  return Float64Array.of(5, 1, 18, 1, 0, 8, 2)
}
function as_of_encounters(times, ends, at) {
  if (times.length !== 14 || ends[0] !== 4 || ends[1] !== 7) return new Uint32Array()
  if (at === 12) return Uint32Array.of(1, 3)
  return Uint32Array.of(at === 10 ? 3 : 0, 1)
}
function seasonal_battle_metrics(hits) {
  if (hits.length !== 30 || !Number.isFinite(hits[4])) return new Float64Array()
  return Float64Array.of(0,5,3,2,-1,1,5,2,1,4,1,1,0,1,3,8,1,1,0,1)
}
function solve_stages(banks, stages, encounters, max, regen, cap) {
  if (banks.length !== 6 || stages.length !== 9 || encounters.length !== 16 ||
      max !== 3 || regen !== 10 || cap !== 3) return new Uint32Array()
  return Uint32Array.of(3,0,1,1,1,0,1,0,2,0,0,1)
}
function replay_allocations(banks, spends, max, regen, cap) {
  if (banks.length !== 6 || spends.length !== 12 || spends[11] !== 60000 ||
      max !== 3 || regen !== 10000 || cap !== 28) return new Uint32Array()
  return Uint32Array.of(28,4)
}
function roster_scenarios(input, full) {
  const seasons = JSON.parse(input)
  if (full !== 2 || seasons.length !== 2 || seasons[0].groups.length !== 3)
    return new Float64Array()
  const single = (damage) => [1,0,0,0,0,0,damage,damage,0]
  return Float64Array.from([
    1,1,0,0,0,0,12,12,0,...single(16),...single(12),
    1,3,0,0,0,0,16,16,0,...single(16),...single(12),
    1,12,12,1,16,16,0,0,0,2,32,32
  ])
}
function guild_token_performance(hits, slots, players, groups, loops) {
  if (hits.length !== 24 || slots.length !== 16 || players.length !== 20 ||
      groups.length !== 3 || loops !== 1) return new Float64Array()
  return Float64Array.of(150,1,6,6,1,500,1,5,12.5,3,45,1,9,9,1,500,2,20,12.5,3,25,1,20,1,0,0,25,1)
}
function target_token_history(hits, slots) {
  if (hits.length !== 12 || slots.length !== 10) return new Float64Array()
  const means = new Float64Array(36)
  means.set([6, 100, 25, 25, 25, 5, 12.5, 6])
  means[35] = 9
  return means
}
function war_zone_captures(battles, after, events) {
  if (battles.length !== 24 || after.length !== 5 || events.length !== 5)
    return new Uint8Array()
  return Uint8Array.of(0,0,1,1,2,1,2,2,0,1,0,1,1)
}
function war_activity(rows, team) {
  const result = Float64Array.of(0,0,0,0,0,Infinity,-Infinity,NaN)
  let selected = -Infinity
  for(let i=0;i<rows.length;i+=4){
    const [time,value,index,kind]=rows.subarray(i,i+4)
    if(Number.isFinite(time)){
      result[5]=Math.min(result[5],time)
      result[6]=Math.max(result[6],time)
    }
    if(kind===1 && Number.isFinite(value) && (time||0)>=selected){
      selected=time||0
      result[7]=value
    }
    if(kind<2)continue
    result[4]++
    const byTeam=index===team?1:2
    const activity=Number.isNaN(index)?(kind-2)%3:byTeam
    const zone=Math.floor((kind-2)/3)
    if(activity)result[activity-1]+=value
    if(zone)result[1+(team>0&&Number.isInteger(team)&&!Number.isNaN(index)?byTeam:zone)]+=value
  }
  if(result[5]===Infinity)result[5]=result[6]=0
  return result
}
function atlas_rank(sizes, scores, limit) {
  let offset = 0
  const result = []
  for (const size of sizes) {
    const rows = Array.from({length:size}, (_,i)=>offset+i)
    rows.sort((a,b)=>scores[2*b]-scores[2*a] || scores[2*b+1]-scores[2*a+1])
    result.push(...rows.slice(0,limit))
    offset += size
  }
  return Uint32Array.from(result)
}
function atlas_best(cells, scores) {
  const winners = new Map()
  cells.forEach((cell,i) => {
    if (!cell) return
    const j = winners.get(cell)
    if (j === undefined || (scores[i*2]-scores[j*2] || scores[i*2+1]-scores[j*2+1]) > 0) winners.set(cell,i)
  })
  return Uint32Array.from(winners.values())
}
function atlas_cells(cells, scores, count) {
  const groups = Array.from({length:count},()=>[])
  cells.forEach((cell,i)=>groups[cell].push(i))
  return Uint32Array.from(groups.flatMap(group=>group.sort((a,b)=>
    scores[b*2]-scores[a*2] || scores[b*2+1]-scores[a*2+1]).slice(0,50)))
}
function encounter_reliability(rows, count) {
  const groups = Array.from({length: count}, () => new Map())
  for (const row of rows) {
    const group = groups[row >>> 16], key = (row & 65535) >>> 1
    group.set(key, group.get(key) || (row & 1))
  }
  return Uint32Array.from(groups.flatMap(g => [[...g.values()].filter(Boolean).length, g.size]))
}
function member_gaps(heroes, gates, ends, width, global) {
  const result = []
  for (let base = 0; base < heroes.length; base += width * 4) {
    function reason(i) {
      const hero = base + gates[i] * 4
      if (!heroes[hero]) return 1
      if (global && heroes[hero] === 2) {
        const active = heroes[hero+2]
        if (Number.isNaN(active)) return 8
        return active < Math.max(gates[i+2] || 0, gates[i+3] || 0) ? 9 : 0
      }
      for (let k = 1; k <= 3; k++) {
        if (Number.isNaN(gates[i+k])) continue
        if (Number.isNaN(heroes[hero+k])) return 2*k
        if (heroes[hero+k] < gates[i+k]) return 2*k+1
      }
      return 0
    }
    for (let j = 1; j < ends.length; j++) {
      const codes = []
      for (let r = ends[j-1]; r < ends[j]; r++) codes.push(reason(4*r))
      const passing = codes.filter(code => code === 0).length
      result.push(passing, codes.filter(code => code === 1).length,
        Math.round(passing / (codes.length || 1) * 100), ...codes)
    }
  }
  return Uint32Array.from(result)
}`
  const capabilityExport = `function playbook_capabilities(heroes,req,ends,pairs,width){
    return Uint8Array.from({length:pairs.length/3},(_,i)=>{
      let best=0
      for(let s=pairs[3*i+1];s<pairs[3*i+2];s++){
        let count=0
        for(let r=ends[s];r<ends[s+1];r++){
          const base=4*(width*pairs[3*i]+req[4*r])
          if(heroes[base] && [1,2,3].every(k=>Number.isNaN(req[4*r+k]) || heroes[base+k]>=req[4*r+k])) count++
        }
        if(ends[s+1]>ends[s]) best=Math.max(best,Math.round(count/(ends[s+1]-ends[s])*100))
      }
      return best
    })
  }`
  const seasonalExport = `function seasonal_replays(input, benchmark) {
    const scores = [], damages = [], indices = []
    let above = 0
    for (let j = 0; j < input.length; j += 4) {
      indices.push(j / 4)
      scores.push(input[j] + (input[j+1] || 0) + input[j+2] / 1e11)
      damages.push(Number.isNaN(input[j+1]) ? -1 : input[j+1])
      if (input[j+1] > benchmark) above++
    }
    indices.sort((a,b) => scores[b] - scores[a])
    const team = indices.find(i => input[4*i+3]) ?? indices[0]
    const best = indices.find(i => damages[i] === Math.max(...damages))
    return Uint32Array.from([...indices.slice(0,5), team, best, above])
  }`
  const strengthExport = `function progression_strength(units, offsets, levels, gates) {
    const out = []
    for(let g=0; g<gates.length; g+=6) {
      for(let i=0; i<offsets.length-1; i++) {
        const machine = units[i*2], rank = units[i*2+1]
        const values = levels.slice(offsets[i],offsets[i+1])
        if(machine ? !values.length : !Number.isFinite(rank)) {out.push(0); continue}
        const min = machine ? Math.min(...values.slice(0,2)) : values.length<2 ? -Infinity : Math.min(...values)
        let j=0
        while(j<3 && (machine || rank>=gates[g+j]) && min>=gates[g+j+3]) j++
        out.push(1+j)
      }
    }
    return Uint8Array.from(out)
  }`
  const progressionExport = `function progression_edges(offsets, units, damage) {
    if (units.includes(0)) return new Uint32Array()
    const rows = Array.from(damage, (_, i) => new Set(units.slice(offsets[i], offsets[i+1])))
    return Uint32Array.from(rows, (row, i) => 1 + rows.findIndex((other, j) =>
      damage[j] > damage[i] && row.size === other.size &&
      [...row].filter(id => other.has(id)).length === row.size - 1
    ))
  }`
  const lineupExport = `function lineup_missing(offsets, units, owned, members) {
    const missing = new Uint32Array((offsets.length - 1) * members)
    for (let team = 0; team + 1 < offsets.length; team++) {
      for (let i = offsets[team]; i < offsets[team + 1]; i++) {
        for (let member = 0; member < members; member++) {
          if (!owned[units[i] * members + member]) missing[team * members + member]++
        }
      }
    }
    return missing
  }`
  const summaryExport = `function lineup_summary(offsets, units, owned, members) {
    const matrix = lineup_missing(offsets, units, owned, members)
    const result = new Uint32Array(2 * (offsets.length - 1))
    for (let i = 0; i + 1 < offsets.length; i++) {
      const row = matrix.subarray(i * members, (i + 1) * members)
      result[2 * i] = row.filter(count => !count).length
      result[2 * i + 1] = Math.min(...row)
    }
    return result
  }`
  const warExport = `function war_ranking(indices, values, warCount, playerCount) {
    const scores = values.filter((_,i) => i%2===0)
    const wars = indices.filter((_,i) => i%3===0)
    const groups = Array.from({ length: warCount }, () => [])
    scores.forEach((score, i) => {
      if (score > 0) groups[wars[i]].push(score)
    })
    const caps = groups.map(values => {
      if (values.length < 5) return Infinity
      values.sort((a, b) => a - b)
      let cap = Infinity
      let best = 3
      // Only the highest 40% can be capture scores.
      for (let i = Math.ceil(values.length * 0.6); i < values.length; i++) {
        const ratio = values[i] / values[i - 1]
        if (values[i] >= 5000 && ratio > best) {
          best = ratio
          cap = values[i - 1]
        }
      }
      return cap % 25 === 1 ? cap - 1 : cap
    })
    const totals = new Float64Array(playerCount*9)
    scores.forEach((score,i)=>{
      const base = indices[i*3+1]*9
      const outcome = indices[i*3+2]
      totals[base]+=Math.min(score,caps[wars[i]])
      totals[base+2+outcome]++
      if(outcome<4) totals[base+1]=Math.round((totals[base+1]+values[i*2+1])*100)/100
    })
    return totals
  }`
  const samplesExport = `function roster_samples(offsets, units, owned, benchmarks) {
    const samples = Array.from(owned, () => ({count:0, measured:0, total:0, bosses:new Set()}))
    const missing = []
    for (let i = 0; i + 1 < offsets.length; i++) {
      const damage = benchmarks[2*i+1]
      for (let j = offsets[i]; j < offsets[i+1]; j++) {
        const s = samples[units[j]]
        if (!owned[units[j]]) missing.push(j)
        if (!s.count) s.first = i
        s.count++
        s.bosses.add(benchmarks[2*i])
        if (Number.isFinite(damage)) {
          s.measured++
          s.total += damage
        }
      }
    }
    return Float64Array.from(samples.flatMap(s =>
      [s.first, s.count, s.measured, s.total, s.bosses.size, ...s.bosses]
    ).concat(missing))
  }`
  const groupsExport = `function optimizer_groups(rows, types, cap) {
    const out = [rows.length / 2], counts = types.map(() => 0)
    for (let i = 0; i < rows.length; i += 2) {
      types.forEach((kind, slot) => {
        if ((rows[i] === slot + 1 || (kind && kind === rows[i+1])) && counts[slot]++ < cap)
          out.push(i/2 * types.length + slot)
      })
    }
    return Uint32Array.from(out)
  }`
  const upgradeExport = `function upgrade_candidates(damage, baseline) {
    const order = Array.from(damage.keys()).sort((a,b) => damage[b] - damage[a])
    return Uint32Array.from([order.indexOf(baseline) + 1,
      ...order.filter(i => damage[i] > (damage[baseline] ?? 0))])
  }`
  const swapExport = `function team_swaps(offsets, units) {
    const pairs = new Uint32Array(2 * (offsets.length - 1))
    for (let i = 1; i < offsets.length; i++) {
      const row = units.slice(offsets[i - 1], offsets[i])
      const outside = row.filter(id => id > 6)
      if (row.length === 6 && outside.length === 1) {
        pairs[2*i-2] = 21 - row.reduce((sum,id) => sum + (id <= 6 ? id : 0),0)
        pairs[2*i-1] = outside[0]
      }
    }
    return pairs
  }`
  const planningExport = `function planning_history(rows, players, start, recent, now) {
  const out = new Float64Array(rows.length / 3 + 4 * players)
  const hits = Array.from({length:players}, () => [])
  for(let i=0;i<rows.length;i+=3) {
    const ms=rows[i], slot=rows[i+1], damage=rows[i+2]
    if(!Number.isFinite(ms)||ms>now) continue
    out[i/3]=Number(ms>=recent)+2*Number(damage>0)
    if(slot && damage>=0) {
      const offset=rows.length/3+4*(slot-1)
      out[offset]++
      out[offset+1]+=Number(ms>=recent)
      if(ms>=start) hits[slot-1].push(Math.floor(ms/1000))
    }
  }
  hits.forEach((times,i)=>out.set(replay_tokens([0,times.length], times, Math.floor(start/1000), Math.floor(now/1000)), rows.length/3+4*i+2))
  return out
}`
  const replayExport = `function replay_tokens(offsets, times, start, now) {
    const out = []
    for (let i=1; i<offsets.length; i++) {
      if (offsets[i] < offsets[i-1] || offsets[i] > times.length) return new Float64Array()
      const hits = Array.from(times.slice(offsets[i-1], offsets[i]), t => ({
        damageType:'Battle', startedOn:new Date(t*1000).toISOString()
      }))
      const result = getTokenAvailability(null,hits,start === undefined ? undefined : new Date(start*1000),new Date(now*1000))
      out.push(result.tokensAvailable, result.tokenNextSeconds ?? 0)
    }
    return Float64Array.from(out)
  }`
  const reservationReference = resolve(
    __dirname,
    '../../../packages/solver-core/scripts/reservation-reference.mjs'
  )
  const aggregateExport = `function aggregate_damage(rows, groups) {
    const out = new Float64Array(groups * 2)
    const weights = new Float64Array(groups)
    for (let i = 0; i < rows.length; i += 5) {
      for (const group of rows.slice(i + 2, i + 5)) {
        if (group >= groups) return new Float64Array()
        out[group * 2] += rows[i] * rows[i + 1]
        out[group * 2 + 1]++
        weights[group] += rows[i + 1]
      }
    }
    weights.forEach((weight, i) => { if (weight) out[i * 2] /= weight })
    return out
  }`
  const classifyExport = `function classify_players(rows, players) {
    if (rows.length % players) return new Float64Array()
    const width = rows.length / players
    const means = Array.from({length: players}, (_, i) => {
      const values = rows.slice(i * width, (i + 1) * width).filter(x => x > 0)
      return [i, values.reduce((a,b) => a+b, 0) / (values.length || 1)]
    })
    return Float64Array.from(means.sort((a,b) => b[1]-a[1]).flatMap(([i, mean], rank) =>
      [i, mean, !mean || rank >= Math.ceil(players * .75) ? 0 : rank < Math.max(1, Math.floor(players / 4)) ? 2 : 1]))
  }`
  const budgetExport = `function encounter_token_budget(avg, hp, min, factor, multiplier, target) {
  const damage = avg * factor
  const needed = damage > 0 ? Math.ceil(hp / damage) : min
  const model = Math.max(min, needed)
  const cap = target > 0 ? Math.max(1, Math.trunc(target)) : 0
  const limit = cap || Infinity
  return new Float64Array([
    Math.min(min, limit), Math.min(model, limit),
    Math.min(Math.max(min, needed * multiplier), limit), model, cap
  ])
}`

  const stageBudgetExport = `function stage_encounter_token_budgets(damage, hp, targets, min, factor, multiplier) {
  const players = damage.length / hp.length
  const result = new Float64Array(hp.length * 5)
  for (const [i, remaining] of hp.entries()) {
    const row = damage.slice(i * players, (i + 1) * players).filter(n => n > 0)
    const avg = row.length ? row.reduce((sum, n) => sum + n, 0) / row.length : 0
    result.set(encounter_token_budget(avg, remaining, min, factor, multiplier, targets[i]), i * 5)
  }
  return result
}`

  const tokenExport = `function tokens_at(current, allocated, elapsed, max, regen) {
  const accrued = Math.floor(Math.max(0, elapsed) / regen)
  return Math.min(max, Math.max(0, current - allocated + accrued))
}`

  const playerTokenExport = `function stage_player_tokens(rows, hard, elapsed, max, regen) {
  return Float64Array.from({ length: rows.length / 4 }, (_, i) => {
    const [available, reserved, current, allocated] = rows.subarray(i * 4)
    const bank = Math.min(max, current - allocated + Math.floor(Math.max(0, elapsed) / regen))
    return Math.max(0, Math.min(bank, available + (hard ? reserved : 0)))
  })
}`

  const reservationExport = `export { referenceReservations as reserve_strong_tokens } from ${JSON.stringify(pathToFileURL(reservationReference).href)}`
  it.each([
    [
      'missing',
      'stage_player_tokens',
      `${reservationExport}\nexport ${stageBudgetExport}`
    ],
    [
      'incorrect',
      'stage_player_tokens',
      `${reservationExport}\nexport ${stageBudgetExport}
export function stage_player_tokens() { return new Float64Array(4) }`
    ],
    ['missing', 'reserve_strong_tokens', ''],
    [
      'trapped',
      'reserve_strong_tokens',
      'export function reserve_strong_tokens() { throw new Error("trap") }'
    ],
    [
      'incorrect',
      'reserve_strong_tokens',
      'export function reserve_strong_tokens() { return new Float64Array([3, 4, 0]) }'
    ],
    ['missing', 'stage_encounter_token_budgets', reservationExport],
    [
      'incorrect',
      'stage_encounter_token_budgets',
      // Valid shape and caps, wrong model requirement for the first encounter.
      `${reservationExport}
export function stage_encounter_token_budgets() {
  return new Float64Array([1, 1, 1, 6, 1, 1, 1, 2, 1, 0, 1, 2, 3, 2, 3])
}`
    ]
  ])('fails for a %s %s export', (_, name, exports) => {
    const legacyPath = writeFixtureModule(
      'mjs',
      `
import { solveAssignments } from ${JSON.stringify(tsSolverUrl)}
export ${tokenExport}
export ${budgetExport}
${exports}
export function solve_raid_assignments_json(inputJson) {
  return JSON.stringify(solveAssignments(JSON.parse(inputJson)))
}
`
    )
    const run = spawnSync(process.execPath, [parityScriptPath, legacyPath], {
      encoding: 'utf8'
    })
    expect(run.status).not.toBe(0)
    expect(run.stderr).toContain(name)
  })

  it('fails with non-zero exit code when the WASM solver throws on invocation', () => {
    const throwingModulePath = writeFixtureModule(
      'mjs',
      `
export function solve_raid_assignments_json() {
  throw new Error('simulated wasm trap')
}
`
    )

    const run = spawnSync(
      process.execPath,
      [parityScriptPath, throwingModulePath],
      { encoding: 'utf8' }
    )
    expect(run.status).not.toBe(0)
  })

  it('fails with non-zero exit code when the WASM solver returns invalid JSON', () => {
    const invalidModulePath = writeFixtureModule(
      'mjs',
      `
export function solve_raid_assignments_json() {
  return '{"invalid":true}'
}
`
    )

    const run = spawnSync(
      process.execPath,
      [parityScriptPath, invalidModulePath],
      { encoding: 'utf8' }
    )
    expect(run.status).not.toBe(0)
  })

  it('fails with non-zero exit code when a web-target initializer rejects', () => {
    const rejectingWebPath = writeFixtureModule(
      'mjs',
      `
export default async function __wbg_init() {
  throw new Error('simulated wasm init failure')
}
export function solve_raid_assignments_json() {
  throw new Error('WASM module not initialized')
}
`
    )

    const run = spawnSync(
      process.execPath,
      [parityScriptPath, rejectingWebPath],
      { encoding: 'utf8' }
    )
    expect(run.status).not.toBe(0)
  })

  it('passes when given a web-target WASM module that requires awaiting default init', () => {
    const webTargetModulePath = writeFixtureModule(
      'mjs',
      `
import { solveAssignments } from ${JSON.stringify(tsSolverUrl)}
export ${tokenExport}
export ${budgetExport}
export ${stageBudgetExport}
export ${playerTokenExport}
export ${aggregateExport}
export ${classifyExport}
import {getTokenAvailability} from ${JSON.stringify(pathToFileURL(calculator).href)}
export { hourly_activity, guild_sessions } from ${JSON.stringify(pathToFileURL(guildReference).href)}
export { referenceRoster as roster_summaries, referenceTrace as season_trace, referenceProjection as roster_projection } from ${JSON.stringify(pathToFileURL(rosterReference).href)}
export { referenceEconomy as season_economy } from ${JSON.stringify(pathToFileURL(economyReference).href)}
export ${replayExport}
export ${planningExport}
export ${lineupExport}
export ${summaryExport}
export ${weeklyExport}
export ${achievementExport}
export ${rotationExport}
export { fallbackPerformance as token_performance } from ${JSON.stringify(pathToFileURL(performanceReference).href)}
export ${warExport}
export ${swapExport}
export ${samplesExport}
export ${upgradeExport}
export ${groupsExport}
export ${sweepExport}
${scoreExports}
export { saved_stage_medians, boss_actuals, target_token_history, guild_token_performance, as_of_encounters, seasonal_battle_metrics, roster_scenarios }
export { solve_stages, replay_allocations }
export { saved_leaderboard }
export { award_standings }
export { target_scores, briefing_targets, history_attempts, season_scores, member_gaps, encounter_reliability, atlas_cells, atlas_best, atlas_rank, war_activity, war_zone_captures, recap_scores, recap_targets, recap_stages, recap_activity }
export ${awardExport}
export ${seasonalExport}
export ${capabilityExport}
export ${strengthExport}
export ${progressionExport}
${reservationExport}
let initialized = false
export default async function __wbg_init() {
  await Promise.resolve()
  initialized = true
}
export function solve_raid_assignments_json(inputJson) {
  if (!initialized) {
    throw new Error('WASM module not initialized')
  }
  return JSON.stringify(solveAssignments(JSON.parse(inputJson)))
}
`
    )

    const run = spawnSync(
      process.execPath,
      [parityScriptPath, webTargetModulePath],
      { encoding: 'utf8' }
    )
    expect(run.status, run.stderr).toBe(0)
  })

  it('passes when given a self-initializing Node.js CJS module', () => {
    const cjsModulePath = writeFixtureModule(
      'cjs',
      `
const { solveAssignments } = require(${JSON.stringify(resolve(__dirname, '../../../packages/solver-core/src/solver.ts'))})
exports.tokens_at = ${tokenExport}
${budgetExport}
exports.encounter_token_budget = encounter_token_budget
exports.stage_encounter_token_budgets = ${stageBudgetExport}
exports.stage_player_tokens = ${playerTokenExport}
exports.aggregate_damage = ${aggregateExport}
exports.classify_players = ${classifyExport}
const {getTokenAvailability} = require(${JSON.stringify(calculator)})
exports.hourly_activity = require(${JSON.stringify(guildReference)}).hourly_activity
exports.guild_sessions = require(${JSON.stringify(guildReference)}).guild_sessions
exports.roster_summaries = require(${JSON.stringify(rosterReference)}).referenceRoster
exports.season_trace = require(${JSON.stringify(rosterReference)}).referenceTrace
exports.roster_projection = require(${JSON.stringify(rosterReference)}).referenceProjection
exports.season_economy = require(${JSON.stringify(economyReference)}).referenceEconomy
${replayExport}
exports.replay_tokens = replay_tokens
exports.planning_history = ${planningExport}
${lineupExport}
exports.lineup_missing = lineup_missing
exports.lineup_summary = ${summaryExport}
exports.weekly_improvement = ${weeklyExport}
exports.achievement_stats = ${achievementExport}
exports.rotation_stats = ${rotationExport}
exports.token_performance = require(${JSON.stringify(performanceReference)}).fallbackPerformance
exports.war_ranking = ${warExport}
exports.team_swaps = ${swapExport}
exports.roster_samples = ${samplesExport}
exports.upgrade_candidates = ${upgradeExport}
exports.optimizer_groups = ${groupsExport}
${sweepExport}
exports.historical_sweeps = historical_sweeps
${scoreExports}
exports.target_scores = target_scores
exports.saved_leaderboard = saved_leaderboard
exports.briefing_targets = briefing_targets
exports.season_scores = season_scores
exports.history_attempts = history_attempts
exports.member_gaps = member_gaps
exports.encounter_reliability = encounter_reliability
exports.atlas_cells = atlas_cells
exports.atlas_rank = atlas_rank
exports.atlas_best = atlas_best
exports.war_activity = war_activity
exports.war_zone_captures = war_zone_captures
exports.saved_stage_medians = saved_stage_medians
exports.boss_actuals = boss_actuals
exports.target_token_history = target_token_history
exports.guild_token_performance = guild_token_performance
exports.as_of_encounters = as_of_encounters
exports.seasonal_battle_metrics = seasonal_battle_metrics
exports.roster_scenarios = roster_scenarios
exports.solve_stages = solve_stages
exports.replay_allocations = replay_allocations
exports.recap_scores = recap_scores
exports.recap_targets = recap_targets
exports.recap_stages = recap_stages
exports.recap_activity = recap_activity
${awardExport}
exports.award_totals = award_totals
exports.award_standings = award_standings
exports.seasonal_replays = ${seasonalExport}
exports.playbook_capabilities = ${capabilityExport}
exports.progression_strength = ${strengthExport}
exports.progression_edges = ${progressionExport}
exports.reserve_strong_tokens = require(${JSON.stringify(reservationReference)}).referenceReservations
exports.solve_raid_assignments_json = function (inputJson) {
  return JSON.stringify(solveAssignments(JSON.parse(inputJson)))
}
`
    )

    const run = spawnSync(process.execPath, [parityScriptPath, cjsModulePath], {
      encoding: 'utf8'
    })
    expect(run.status, run.stderr).toBe(0)
  })
})

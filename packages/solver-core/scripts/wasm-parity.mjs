import { compareGuildAnalysis } from './guild-parity.mjs'
import { checkAsOfEncounters } from './as-of-parity.mjs'
import { checkSeasonalBattles } from './seasonal-battle-parity.mjs'
import { checkRosterScenarios } from './roster-scenarios-parity.mjs'
import { checkStageSolves } from './stage-solves-parity.mjs'
import { checkSavedLeaderboard } from './leaderboard-parity.mjs'
import { checkAwardStandings } from './award-standings-parity.mjs'
import { checkRecapTargets } from './recap-targets-parity.mjs'
import { checkGuildPerformance } from './guild-performance-parity.mjs'
import { compareAttempts } from './history-attempts-parity.mjs'
import { comparePlanning } from './planning-history-parity.mjs'
import { compareGroups } from './optimizer-groups-parity.mjs'
import { comparePlayerHistory } from './player-history-parity.mjs'
import { compareUnitSamples } from './unit-samples-parity.mjs'
import { compareSavedHistory } from './saved-history-parity.mjs'
import { compareSessions, compareSpend } from './session-parity.mjs'
import { compareProjectionTokens } from './projection-token-parity.mjs'
import { compareWarActivity } from './war-activity-parity.mjs'
import { compareReliability } from './reliability-parity.mjs'
import {
  compareAtlasCells,
  compareAtlasBest,
  compareBossRanking
} from './atlas-parity.mjs'
import { compareTrends } from './season-trends-parity.mjs'
import { comparePrefixes } from './roster-prefix-parity.mjs'
import { compareUpgrades } from './upgrade-parity.mjs'
import {
  compareProgressionChoices,
  compareReachablePaths,
  compareProgressionScores
} from './progression-parity.mjs'
import {
  compareCoverage,
  compareSelection,
  compareRosterGaps
} from './coverage-parity.mjs'
import { compareBattleRanking } from './war-ranking-parity.mjs'
import { compareInvestments } from './investment-parity.mjs'
import { compareGuildReplay } from './guild-replay-parity.mjs'
import { compareHerald } from './herald-parity.mjs'
import { compareProjection } from './projection-parity.mjs'
import { compareEncounterMeans } from './encounter-parity.mjs'
import { compareBossHourly } from './boss-hourly-parity.mjs'
import { compareBossLoops } from './boss-loops-parity.mjs'
import { compareHistory } from './historical-parity.mjs'
import { compareLineupReports } from './lineup-comparison-parity.mjs'
import {
  compareWarReader,
  compareWarTeams,
  timeWarTeams
} from './war-team-parity.mjs'
import { compareCapabilities, compareMemberGaps } from './capability-parity.mjs'
import { compareOfficerChoices } from './officer-parity.mjs'
import { compareRosterBatches, compareSeasonTrace } from './roster-parity.mjs'
import { weeklyImprovement } from '../../../app/lib/officer-briefing/weekly-improvement.ts'
import { raidHistory } from '../../../app/lib/achievements/raid-history.ts'
import { applyQualifyingSweepException } from '../../../app/lib/calculations/utils/sweep-helpers.ts'
import { fallbackPerformance } from '../../../app/lib/boss-assignments/token-performance-fallback.ts'
import { referenceEconomy } from './economy-reference.mjs'
import { getTokenAvailability } from '../../../app/lib/calculations/token-calculation.ts'
import assert from 'node:assert/strict'
import { pathToFileURL } from 'node:url'
import { resolve } from 'node:path'

import { initNodeSolver } from '../../../app/lib/boss-assignments/init-node-solver.ts'
import {
  initWasmSolver,
  isWasmSolverLoaded,
  registerWasmSolver,
  solveAssignments,
  solveAssignmentsWithWasm
} from '../src/index.ts'
import { solveAssignments as solveAssignmentsTs } from '../src/solver.ts'
import {
  plannerBatch,
  encounterTokenBudgetWithWasm,
  reserveStrongTokensWithWasm,
  stageEncounterTokenBudgetsWithWasm,
  stagePlayerTokensWithWasm,
  tokensAtWithWasm
} from '../src/wasmLoader.ts'
import { referenceReservations } from './reservation-reference.mjs'

const wasmSpecifier =
  process.argv[2] && !process.argv[2].startsWith('--bench-')
    ? pathToFileURL(resolve(process.argv[2])).href
    : undefined

/** @type {Array<{ name: string; inputs: import('../src/solver.ts').SolverInputs }>} */
const cases = [
  {
    name: 'empty inputs',
    inputs: { players: [], bosses: [], scores: {} }
  },
  {
    name: 'basic single-tier with per-player cap',
    inputs: {
      players: [
        { id: 'p1', name: 'Alpha', maxTokens: 5 },
        { id: 'p2', name: 'Beta', maxTokens: 4 }
      ],
      bosses: [
        {
          id: 'b1',
          name: 'Boss 1',
          level: 'L1',
          isPrime: true,
          requiredTokens: 5,
          minTokens: 3,
          maxTokens: 6,
          priorityRank: 1,
          maxTokensPerPlayer: 3
        }
      ],
      scores: {
        p1: { b1: 100 },
        p2: { b1: 75 }
      }
    }
  },
  {
    name: 'multi-tier priority ordering and zero vs null scores',
    inputs: {
      players: [
        { id: 'p1', name: 'Alpha', maxTokens: 3 },
        { id: 'p2', name: 'Beta', maxTokens: 3 },
        { id: 'p3', name: 'Gamma', maxTokens: 3 }
      ],
      bosses: [
        {
          id: 'b-high',
          name: 'High Priority',
          level: 'L5',
          isPrime: false,
          requiredTokens: 4,
          minTokens: 4,
          maxTokens: 6,
          priorityRank: 1,
          maxTokensPerPlayer: 2
        },
        {
          id: 'b-low',
          name: 'Low Priority',
          level: 'L4',
          isPrime: true,
          requiredTokens: 4,
          minTokens: 2,
          maxTokens: 5,
          priorityRank: 2,
          maxTokensPerPlayer: 3
        }
      ],
      scores: {
        p1: { 'b-high': 250, 'b-low': 100 },
        p2: { 'b-high': null, 'b-low': 180 },
        p3: { 'b-high': 0, 'b-low': 90 }
      }
    }
  },
  {
    name: 'fractional token caps and tie-breaking',
    inputs: {
      players: [
        { id: 'p1', name: 'One', maxTokens: 3.9 },
        { id: 'p2', name: 'Two', maxTokens: 2.7 },
        { id: 'p3', name: 'Three', maxTokens: 4.1 }
      ],
      bosses: [
        {
          id: 'b1',
          name: 'First',
          level: 'L3',
          isPrime: true,
          requiredTokens: 4,
          minTokens: 1,
          maxTokens: 4,
          priorityRank: 1,
          maxTokensPerPlayer: 2
        },
        {
          id: 'b2',
          name: 'Second',
          level: 'L3',
          isPrime: false,
          requiredTokens: 4,
          minTokens: 1,
          maxTokens: 4,
          priorityRank: 1,
          maxTokensPerPlayer: 2
        }
      ],
      scores: {
        p1: { b1: 50, b2: 50 },
        p2: { b1: 50, b2: 50 },
        p3: { b1: 50, b2: 50 }
      }
    }
  },
  {
    name: 'fractional boss demand, edge caps, and priority ranks',
    inputs: {
      players: [
        { id: 'p1', name: 'One', maxTokens: 4.9 },
        { id: 'p2', name: 'Two', maxTokens: 3.6 }
      ],
      bosses: [
        {
          id: 'b-early',
          name: 'Early Fractional Tier',
          level: 'L2',
          isPrime: true,
          requiredTokens: 2.5,
          minTokens: 1.9,
          maxTokens: 5.8,
          priorityRank: 0.5,
          maxTokensPerPlayer: 2.7
        },
        {
          id: 'b-late',
          name: 'Later Fractional Tier',
          level: 'L3',
          isPrime: false,
          requiredTokens: 3.5,
          minTokens: 2.1,
          maxTokens: 4.9,
          priorityRank: 1.5,
          maxTokensPerPlayer: 2.9
        }
      ],
      scores: {
        p1: { 'b-early': 120.5, 'b-late': 80 },
        p2: { 'b-early': -10, 'b-late': 95.25 }
      }
    }
  }
]

// The stage planner ranks primes before the main encounter. Exercise both
// a standalone main and the residual budget after the first tier.
for (const demand of [1.9, 4.9, 9.9]) {
  const main = {
    id: 'main',
    name: 'Main',
    level: 'L1',
    isPrime: false,
    requiredTokens: demand,
    minTokens: 0,
    maxTokens: 10,
    priorityRank: 1,
    maxTokensPerPlayer: 2.9
  }
  cases.push({
    name: `ordered singleton with demand ${demand}`,
    inputs: {
      players: ['z', 'a', 'm', 'm', 'zero', 'absent', 'missing'].map((id) => ({
        id,
        name: id,
        maxTokens: 3.8
      })),
      bosses:
        demand < 2
          ? [main]
          : [
              main,
              {
                ...main,
                id: 'prime',
                isPrime: true,
                priorityRank: 0,
                requiredTokens: 3.5
              }
            ],
      scores: {
        z: { main: 1, prime: 10 },
        a: { main: 1.00000000075, prime: 5 },
        m: { main: 1.0000000015 },
        zero: { main: 0 },
        absent: { main: null }
      }
    }
  })
}

// 1. Verify fallback before WASM is loaded
assert.equal(isWasmSolverLoaded(), false, 'WASM should not be loaded initially')
assert.equal(reserveStrongTokensWithWasm([3], [1], 0.5), null)
for (const testCase of cases) {
  assert.equal(
    solveAssignmentsWithWasm(testCase.inputs),
    null,
    `Direct WASM call must return null before loading for case: ${testCase.name}`
  )
  const fallbackResult = solveAssignments(testCase.inputs)
  const tsResult = solveAssignmentsTs(testCase.inputs)
  assert.deepEqual(
    fallbackResult,
    tsResult,
    `Fallback mismatch for case: ${testCase.name}`
  )
}

// 2. In a fresh process use the same default path as the server planners.
const loaded = wasmSpecifier
  ? await initWasmSolver(wasmSpecifier)
  : await initNodeSolver()
assert.equal(
  loaded,
  true,
  `Expected to load compiled WASM bundle from ${wasmSpecifier ?? 'the app root'}`
)
assert.equal(
  isWasmSolverLoaded(),
  true,
  'isWasmSolverLoaded() must be true after initialization'
)

for (const testCase of cases) {
  const directWasmResult = solveAssignmentsWithWasm(testCase.inputs)
  assert.notEqual(
    directWasmResult,
    null,
    `Direct WASM invocation failed or returned invalid output for case: ${testCase.name}`
  )
  const tsResult = solveAssignmentsTs(testCase.inputs)
  assert.deepEqual(
    directWasmResult,
    tsResult,
    `Direct WASM vs TS parity mismatch for case: ${testCase.name}`
  )
  const publicResult = solveAssignments(testCase.inputs)
  assert.deepEqual(
    publicResult,
    directWasmResult,
    `Public solveAssignments vs direct WASM mismatch for case: ${testCase.name}`
  )
}

// The loader returns null on a missing or failed export. No TS fallback here.
let reservationCases = 0
function checkReservations(budgets, damage, fraction) {
  const label = `reserve_strong_tokens case ${++reservationCases} (${budgets.length} players, ${damage.length / budgets.length} stages, fraction ${fraction})`
  const actual = reserveStrongTokensWithWasm(budgets, damage, fraction)
  assert.notEqual(actual, null, `${label} missing, trapped or invalid`)
  assert.deepEqual(
    actual,
    referenceReservations(budgets, damage, fraction),
    label
  )
}

// Repeated rows, stage order after exhaustion, signed-zero ties, and JS limits.
checkReservations([5, 4, 0], [90, 90, 100, 0, 40, 100, 90, 90, 100], 0.5)
checkReservations([1, 3, 2], [3, 2, 1, 3, 1, 2], 0.6)
checkReservations([3, 3], [1, 2, -0, 0], 0.5)
checkReservations(
  [Number.MAX_SAFE_INTEGER, 1],
  [Number.MAX_VALUE, -Number.MAX_VALUE],
  0.4
)
checkReservations([0, 0], [2, -1], 1)
for (const players of [1, 2, 5, 12, 30]) {
  const budgets = Array.from({ length: players }, (_, i) => (i * 7 + 3) % 10)
  for (const stages of [1, 2, 3, 8]) {
    const damage = Array.from(
      { length: players * stages },
      (_, i) => (((i * 7 + Math.floor(i / players) ** 2) % 11) - 4) / 3
    )
    for (const fraction of [0, 0.01, 1 / 3, 0.4, 0.75, 1]) {
      checkReservations(budgets, damage, fraction)
    }
  }
}

assert.deepEqual(encounterTokenBudgetWithWasm(100, 281, 2, 0.7, 2, 1.9), {
  minTokens: 1,
  requiredTokens: 1,
  maxTokens: 1,
  modelRequiredTokens: 5,
  officerCap: 1
})
assert.deepEqual(encounterTokenBudgetWithWasm(0, 281, 3, 0.7, 2, null), {
  minTokens: 3,
  requiredTokens: 3,
  maxTokens: 6,
  modelRequiredTokens: 3,
  officerCap: null
})
assert.deepEqual(encounterTokenBudgetWithWasm(90, 63, 1, 0.7, 2, 3), {
  minTokens: 1,
  requiredTokens: 2,
  maxTokens: 3,
  modelRequiredTokens: 2,
  officerCap: 3
})

// Hand-calculated rows, independent of both scalar implementations.
function checkStageBudgets(rows, minimum, expected, pessimism = 0.7) {
  const actual = stageEncounterTokenBudgetsWithWasm(rows, minimum, pessimism, 2)
  assert.notEqual(
    actual,
    null,
    'stage_encounter_token_budgets missing, trapped or invalid'
  )
  assert.deepEqual(
    actual.map((b) => [
      b.minTokens,
      b.requiredTokens,
      b.maxTokens,
      b.modelRequiredTokens,
      b.officerCap
    ]),
    expected,
    'stage_encounter_token_budgets mismatch'
  )
}

// Positive means of 100, no signal and 90. Scaling 90 before division matters.
checkStageBudgets(
  [
    { damage: [80, 0, 120], remainingHp: 281, officerTarget: 1.9 },
    { damage: [0, -1, 0], remainingHp: 70, officerTarget: null },
    { damage: [85, 95, 0], remainingHp: 63, officerTarget: 3 }
  ],
  1,
  [
    [1, 1, 1, 5, 1],
    [1, 1, 2, 1, null],
    [1, 2, 3, 2, 3]
  ]
)
checkStageBudgets(
  [
    { damage: [100], remainingHp: 70, officerTarget: null },
    { damage: [0], remainingHp: 70, officerTarget: 0.5 }
  ],
  3,
  [
    [3, 3, 3, 3, null],
    [1, 1, 1, 3, 1]
  ]
)
// Only the second sum retains both units. Reordering either row changes a ceiling.
const large = 2 ** 53
const boundary = (large + 2) / 3
checkStageBudgets(
  [
    { damage: [large, 1, 1], remainingHp: boundary, officerTarget: null },
    { damage: [1, 1, large], remainingHp: boundary, officerTarget: null }
  ],
  0,
  [
    [0, 2, 4, 2, null],
    [0, 1, 2, 1, null]
  ],
  1
)

// Available, reserved, bank and prior spend, in synthetic roster order.
const roster = () =>
  new Float64Array([0.5, 1.25, 2, 0.5, 5, 0, 0, 1, -1, 2, 3, 0, 8, 0, 2.5, 0])
for (const [hard, seconds, expected] of [
  [false, -1, [0.5, 0, 0, 2.5]],
  [true, 9.99, [1.5, 0, 1, 2.5]],
  [true, 10, [1.75, 0, 1, 3]],
  [false, 30, [0.5, 2, 0, 3]]
]) {
  assert.deepEqual(
    stagePlayerTokensWithWasm(roster, hard, seconds, 3, 10),
    new Float64Array(expected),
    `stage_player_tokens mismatch for hard=${hard} at ${seconds}s`
  )
}

assert.equal(tokensAtWithWasm(2.5, 1, 9.99, 3, 10), 1.5)
assert.equal(tokensAtWithWasm(2.5, 1, 10, 3, 10), 2.5)
assert.equal(tokensAtWithWasm(2.5, 1, 20, 3, 10), 3)
assert.equal(tokensAtWithWasm(1, 3, 10, 3, 10), 0)

const awardBatch = plannerBatch('award_totals')
checkAwardStandings(plannerBatch('award_standings'))
assert.ok(awardBatch, 'Missing award_totals')
for (let players = 1; players <= 30; players++) {
  const rows = [],
    expected = []
  for (let id = 0; id < players; id++) {
    const hp = 100 + id
    rows.push(id, 0, hp, id, -1, 0)
    rows.push(id, hp - 1, hp, id, hp, hp)
    rows.push(id, hp + 1, hp, id, 7, 0)
    expected.push(2 * hp + 8, 3, 1, 2, 2)
  }
  assert.deepEqual(
    awardBatch(Float64Array.from(rows), players),
    Float64Array.from(expected)
  )
}

const historicalBatch = plannerBatch('historical_sweeps')
assert.ok(historicalBatch, 'Missing historical_sweeps')
{
  const groups = [],
    hits = [],
    expected = []
  for (const [total, count, cluster, guild, finishes] of [
    [20, 2, 8, 12, [9, 10, 12]],
    [0, 0, 0, 10, [10, 11]],
    [40, 2, 30, 0, [29, 30, 31]],
    [3, 2, 1, 2, [2 ** 53, 2 ** 53]]
  ]) {
    groups.push(total, count, cluster, guild, finishes.length)
    hits.push(...finishes)
    for (const reference of [cluster, guild]) {
      const value = applyQualifyingSweepException(
        total,
        count,
        finishes,
        reference,
        count ? total / count : 0
      )
      expected.push(value.adjustedDamage, value.adjustedCount)
    }
  }
  assert.deepEqual(
    historicalBatch(Float64Array.from(groups), Float64Array.from(hits)),
    Float64Array.from(expected)
  )
}

{
  const achievements = plannerBatch('achievement_stats')
  assert.ok(achievements, 'Missing achievement_stats')
  const clock = Date.parse('2025-01-15T00:00:00Z')
  const history = Array.from({ length: 1024 }, (_, i) => ({
    Season: [null, '', 'S2', 'S1', 'S3'][i % 5],
    startedOn: [
      null,
      'invalid',
      '2025-01-01T00:00:00Z',
      '2024-12-31T23:59:59.999Z',
      '2025-01-02T01:00:00+02:00',
      '1969-12-31T23:59:59Z'
    ][i % 6],
    completedOn: '2025-01-03T00:00:00Z',
    damageType: ['Bomb', 'Battle', null][i % 3],
    damageDealt: [null, NaN, 100, -2, 0, 99.5, 120][i % 7],
    maxHp: i % 13 ? 100 : null,
    remainingHp: [null, 0, 5, 5.01, 1, -1, 10, 0][i % 8],
    encounterType: ['Prime', 'prime', 'other'][i % 3],
    encounterId: i % 4 === 0 ? null : i % 2,
    encounterIndex: 1
  }))
  const reference = raidHistory(history, clock, null)
  const { seasonCount, submissionCount, ...metrics } = reference.stats
  assert.equal(submissionCount, history.length)
  let actual
  const result = raidHistory(history, clock, (packed, count) => {
    assert.equal(count, seasonCount)
    actual = achievements(packed, count)
    return actual
  })
  assert.deepEqual(actual, Float64Array.from(Object.values(metrics)))
  assert.deepEqual(result, reference)
}

const rotationBatch = plannerBatch('rotation_stats')
assert.ok(rotationBatch, 'Missing rotation_stats')
// Equal times keep input order. A missing final HP uses the first known
// max HP in completion order. The newest loop never supplies previous tokens.
const rotationHits = [
  [0, 0, 20, 2, 3, NaN],
  [1, 0, 30, 4, NaN, 20],
  [0, 0, 20, 3, 0, NaN],
  [1, 0, 10, 1, 4, 5],
  [0, 2, 40, 0, NaN, 0],
  [1, 1, 50, 0, NaN, NaN]
]
assert.deepEqual(
  rotationBatch(Float64Array.from(rotationHits.flat()), 3),
  Float64Array.of(5, 3, 2, 2, 5, 2, 1, 2, 0, 0, 0, 0)
)

const performanceBatch = plannerBatch('token_performance')
assert.ok(performanceBatch, 'Missing token_performance')
// Include both gates at equality, rejected sweeps, an unknown loop,
// a sweep-only player, a zero hit and a zero reference.
for (const [hits, refs, loops] of [
  [
    [
      [0, 0, 10, 1],
      [1, -1, 20, 0],
      [0, 0, 0, 0],
      [1, 1, 19, 1],
      [1, 1, 20, 1],
      [2, 2, 10, 1],
      [3, 3, 0, 0],
      [3, 3, 90, 1],
      [0, -1, 9, 1]
    ],
    [10, 10, 10, 0],
    4
  ],
  [
    [
      [0, 0, 2 ** 53, 1],
      [0, 0, 2 ** 53, 1],
      [0, 0, 1, 0],
      [0, 0, 2, 0]
    ],
    [1],
    1
  ],
  [
    [
      [0, -1, 0.1, 0],
      [0, -1, 0.2, 0],
      [0, -1, 0.15, 1],
      [0, -1, 0.16, 1]
    ],
    [0.1],
    0
  ]
]) {
  const rows = Float64Array.from(hits.flat())
  const references = Float64Array.from(refs)
  assert.deepEqual(
    performanceBatch(rows, references, loops),
    fallbackPerformance(rows, references, loops)
  )
}

compareGuildAnalysis()
compareRosterBatches()
compareSeasonTrace()

const aggregate = plannerBatch('aggregate_damage')
const classify = plannerBatch('classify_players')
assert.ok(aggregate, 'Missing aggregate_damage')
assert.ok(classify, 'Missing classify_players')
// One shared target and an underflowed hit from a second player.
assert.deepEqual(
  aggregate(
    Float64Array.of(30, 0.5, 0, 1, 2, 90, 1, 0, 1, 2, 40, 0, 3, 4, 2),
    5
  ),
  Float64Array.of(70, 2, 70, 2, 70, 3, 0, 1, 0, 1)
)
const w = Math.pow(0.5, 1 / 21)
const mean = (11 * w + 17) / (w + 1)
assert.deepEqual(
  aggregate(Float64Array.of(11, w, 0, 1, 2, 17, 1, 0, 1, 2), 3),
  Float64Array.of(mean, 2, mean, 2, mean, 2)
)
assert.equal(aggregate(Float64Array.of(1, 1, 0, 1, 3), 3).length, 0)
assert.deepEqual(
  classify(Float64Array.of(0, 0, 10, 30, 20, 0, 5, 1), 4),
  Float64Array.of(1, 20, 2, 2, 20, 1, 3, 3, 1, 0, 0, 0)
)
assert.deepEqual(
  classify(Float64Array.of(8, 8, 8, 8, 8), 5),
  Float64Array.of(0, 8, 2, 1, 8, 1, 2, 8, 1, 3, 8, 1, 4, 8, 0)
)
assert.equal(classify(Float64Array.of(1, 2, 3), 2).length, 0)

// Compare generated bindings with the app's independent date-based replay.
const economy = plannerBatch('season_economy')
assert.ok(economy)
for (let i = 0; i < 100; i++) {
  const input = Float64Array.from(
    Array.from({ length: 1 + (i % 31) }, (_, j) => [
      (j % 6) - 0.75,
      ((i + j) % 33) - 0.1,
      ((i * j) % 55) - 2
    ]).flat()
  )
  const options = [i % 25, (i % 21) / 4, 1 + (i % 9), 28 + (i % 3) / 4, 2]
  assert.deepEqual(
    economy(input, ...options),
    referenceEconomy(input, ...options)
  )
}

const replay = plannerBatch('replay_tokens')
assert.ok(replay)
// Saved queue and replacement pass whole seconds, then budget in the same order.
// A capped bank spent at the snapshot and a no-hit bank both report zero next.
{
  const hits = [[], [43201], [1, 0], Array(28).fill(0)]
  const banks = replay(
    Uint32Array.of(0, 0, 1, 3, 31),
    Float64Array.from(hits.flat()),
    0,
    43201
  )
  assert.deepEqual(banks, Float64Array.of(3, 0, 2, 0, 1, 43199, 1, 43199))
  const rows = Float64Array.from(
    hits.flatMap((times, i) => [banks[2 * i], times.length, 0])
  )
  assert.deepEqual(
    economy(rows, 1, 0.5, 1, 28, 2),
    referenceEconomy(
      Float64Array.of(3, 0, 0, 2, 1, 0, 1, 2, 0, 1, 28, 0),
      1,
      0.5,
      1,
      28,
      2
    )
  )
}
for (const start of [undefined, 0, 100]) {
  for (const now of [-1, 0, 1, 43199, 43200, 43201, 86400, 345601]) {
    const histories = [
      [],
      [0],
      [-10, 0, -10],
      [43200, 0, 43200, 43200],
      [172801, 1],
      [0, 0, 129601]
    ]
    for (let i = 1; i <= 32; i++) {
      histories.push(
        Array.from(
          { length: i },
          (_, j) => ((i * 7919 + j * 65537) % 345600) - 60
        )
      )
    }
    const offsets = [0]
    const expected = histories.flatMap((times) => {
      offsets.push(offsets.at(-1) + times.length)
      const value = getTokenAvailability(
        null,
        times.map((time) => ({
          displayName: '',
          damageType: 'Battle',
          startedOn: new Date(time * 1000 + 999).toISOString()
        })),
        start === undefined ? undefined : new Date(start * 1000),
        new Date(now * 1000 + 123)
      )
      return [value.tokensAvailable, value.tokenNextSeconds ?? 0]
    })
    assert.deepEqual(
      replay(
        Uint32Array.from(offsets),
        Float64Array.from(histories.flat()),
        start,
        now
      ),
      Float64Array.from(expected)
    )
  }
}
assert.equal(
  replay(Uint32Array.of(0, 2, 1), Float64Array.of(1), 0, 0).length,
  0
)
const lineupMissing = plannerBatch('lineup_missing')
assert.ok(lineupMissing, 'Missing lineup_missing')
const lineupSummary = plannerBatch('lineup_summary')
compareUnitSamples(plannerBatch('roster_samples'))
assert.ok(lineupSummary, 'Missing lineup_summary')
const ownershipTeams = Array.from({ length: 100 }, (_, i) =>
  Array.from({ length: 1 + (i % 6) }, (_, j) => (i + j) % 17)
)
const ownershipUnits = Array.from({ length: 17 }, (_, i) => i)
const ownershipOffsets = [0]
for (const team of ownershipTeams)
  ownershipOffsets.push(ownershipOffsets.at(-1) + team.length)
for (const width of [1, 30, 33]) {
  const rosters = Array.from(
    { length: width },
    (_, i) => new Set(ownershipUnits.filter((id) => (id + i) % 7 !== 0))
  )
  const expected = ownershipTeams.flatMap((team) =>
    rosters.map((roster) => team.filter((id) => !roster.has(id)).length)
  )
  const offsets = Uint32Array.from(ownershipOffsets)
  const units = Uint32Array.from(ownershipTeams.flat())
  const owned = Uint8Array.from(
    ownershipUnits.flatMap((id) => rosters.map((r) => Number(r.has(id))))
  )
  const matrix = lineupMissing(offsets, units, owned, width)
  assert.deepEqual(matrix, Uint32Array.from(expected))
  const summary = lineupSummary(offsets, units, owned, width)
  assert.equal(matrix.length, 100 * width)
  assert.equal(summary.length, 200)
  const pairs = ownershipTeams.flatMap((_, i) => {
    const row = expected.slice(i * width, (i + 1) * width)
    return [row.filter((count) => count === 0).length, Math.min(...row)]
  })
  assert.deepEqual(summary, Uint32Array.from(pairs))
}

// Compare the generated export with set differences, including every swap slot.
compareUpgrades(plannerBatch('upgrade_candidates'))
comparePlanning(plannerBatch('planning_history'))
compareAttempts(plannerBatch('history_attempts'), plannerBatch('season_scores'))
compareGroups(plannerBatch('optimizer_groups'))
const teamSwaps = plannerBatch('team_swaps')
assert.ok(teamSwaps, 'Missing team_swaps')
const original = [1, 2, 3, 4, 5, 6]
const swapRows = [[], original, original.slice(1), [2, 3, 4, 5, 7, 8]]
for (let incoming = 7; incoming <= 22; incoming++) {
  for (const removed of original) {
    swapRows.push(
      original.map((id) => (id === removed ? incoming : id)).reverse()
    )
  }
}
const swapOffsets = [0]
const expectedSwaps = []
for (const row of swapRows) {
  swapOffsets.push(swapOffsets.at(-1) + row.length)
  const removed = original.filter((id) => !row.includes(id))
  const added = row.filter((id) => !original.includes(id))
  expectedSwaps.push(
    ...(removed.length === 1 && added.length === 1
      ? [removed[0], added[0]]
      : [0, 0])
  )
}
assert.deepEqual(
  teamSwaps(Uint32Array.from(swapOffsets), Uint32Array.from(swapRows.flat())),
  Uint32Array.from(expectedSwaps)
)

await compareCapabilities(plannerBatch('playbook_capabilities'))
await compareMemberGaps(plannerBatch('member_gaps'))
const reliability = plannerBatch('encounter_reliability')
const recapScores = plannerBatch('recap_scores')
checkRecapTargets(plannerBatch('recap_targets'))
const recapStages = plannerBatch('recap_stages')
const activity = plannerBatch('recap_activity')
assert.ok(activity, 'Missing recap_activity')
const events = Float64Array.of(
  2,
  1,
  2,
  1,
  1,
  0,
  7,
  0,
  0,
  0,
  1,
  4,
  6,
  0,
  -1,
  -1,
  -1,
  -1,
  0,
  0,
  1,
  2,
  8,
  -1
)
assert.deepEqual(
  activity(events),
  Float64Array.of(1, 7, 1, 7, 1, 7, 0, 1, 6, 1, 6, 1)
)
assert.equal(activity(events.subarray(1)).length, 0)
assert.ok(recapStages, 'Missing recap_stages')
assert.deepEqual(
  recapStages(Float64Array.of(4, 1, 0, 7, 2, -1, -1, 3, 0, 0)),
  Float64Array.of(2, 3.5, 1, 7, 1, -1, 1, 0)
)
assert.equal(recapStages(Float64Array.of(1, 0, -1)).length, 0)
assert.ok(recapScores, 'Missing recap_scores')
// Frozen sweep gate, missing damage and a separate zero-only lap.
assert.deepEqual(
  recapScores(
    Float64Array.of(
      4,
      2,
      0,
      100,
      0,
      0,
      200,
      1,
      0,
      100,
      1,
      1,
      -1,
      0,
      1,
      1,
      0,
      0,
      0
    )
  ),
  Float64Array.of(
    100,
    100,
    3,
    400,
    200,
    3,
    400,
    1,
    0,
    -1,
    0,
    0,
    0,
    0,
    1,
    0,
    0,
    0,
    0
  )
)
const savedMedians = plannerBatch('saved_stage_medians')
assert.ok(savedMedians, 'Missing saved_stage_medians')
const attempts = [1, 2, 3].flatMap((season) =>
  [season * 1000, 0, 500].flatMap((ms) => [
    season,
    9,
    Number.MAX_SAFE_INTEGER,
    ms
  ])
)
assert.deepEqual(
  savedMedians(Float64Array.of(...attempts, 3, 0, 0, 3001), 3),
  Float64Array.of(10, 0, 1.5, 2, 6, 3, 1)
)
assert.deepEqual(
  savedMedians(Float64Array.of(1, 0, 0, NaN), 3),
  new Float64Array()
)
const bossActuals = plannerBatch('boss_actuals')
assert.ok(bossActuals, 'Missing boss_actuals')
assert.deepEqual(
  bossActuals(
    Float64Array.from(
      [
        [0, 0, 50, 0, 100],
        [0, 1, 90, 1, 100],
        [1, 0, 50, 1, 100],
        [0, 0, 100, 0, 100],
        [0, 0, 50, 0, 0]
      ].flat()
    ),
    Float64Array.of(600, 900)
  ),
  Float64Array.of(5, 1, 18, 1, 0, 8, 2)
)
assert.deepEqual(
  bossActuals(Float64Array.of(0, 0, Infinity, 1, 0), Float64Array.of(1)),
  new Float64Array()
)
checkGuildPerformance(plannerBatch('guild_token_performance'))
checkAsOfEncounters(plannerBatch('as_of_encounters'))
checkSeasonalBattles(plannerBatch('seasonal_battle_metrics'))
checkRosterScenarios(plannerBatch('roster_scenarios'))
checkSavedLeaderboard(plannerBatch('saved_leaderboard'))
checkStageSolves(
  plannerBatch('solve_stages'),
  plannerBatch('replay_allocations')
)
const targetHistory = plannerBatch('target_token_history')
assert.ok(targetHistory, 'Missing target_token_history')
const targetMeans = new Float64Array(36)
targetMeans.set([6, 100, 25, 25, 25, 5, 12.5, 6])
targetMeans[35] = 9
assert.deepEqual(
  targetHistory(
    Float64Array.of(0, 100, 1, 10, 2, 25, 1, 40, 3, 25, 4, 5),
    Float64Array.of(0, 500, 0, 500, 0, 0, 1, 150, 29, 45)
  ),
  targetMeans
)
assert.deepEqual(
  targetHistory(Float64Array.of(0, 10), Float64Array.of(30, 10)),
  new Float64Array()
)
const warActivity = plannerBatch('war_activity')
assert.ok(warActivity, 'Missing war_activity')
const captures = plannerBatch('war_zone_captures')
assert.ok(captures, 'Missing war_zone_captures')
assert.deepEqual(
  captures(
    Uint32Array.from(
      [
        [0, 0, 0],
        [0, 0, 0],
        [0, 1, 0],
        [2, 2, 2],
        [2, 2, 3],
        [3, 3, 4],
        [5, 3, 5],
        [0, 3, 5]
      ].flat()
    ),
    Uint8Array.of(0, 2, 1, 0, 1),
    Uint32Array.of(1, 2, 3, 2, 5)
  ),
  Uint8Array.of(0, 0, 1, 1, 2, 1, 2, 2, 0, 1, 0, 1, 1)
)
const atlasRank = plannerBatch('atlas_rank')
assert.ok(atlasRank, 'Missing atlas_rank')
const atlasBest = plannerBatch('atlas_best')
assert.ok(atlasBest, 'Missing atlas_best')
const atlasCells = plannerBatch('atlas_cells')
assert.ok(atlasCells, 'Missing atlas_cells')
assert.deepEqual(
  atlasCells(Uint32Array.of(1, 0, 1), Float64Array.of(1, 2, 0, 0, 1, 3), 2),
  Uint32Array.of(1, 2, 0)
)
assert.ok(reliability, 'Missing encounter_reliability')
assert.deepEqual(
  reliability(Uint32Array.of(0, 65536, 1, 2, 1), 2),
  Uint32Array.of(1, 2, 0, 1)
)
const seasonal = plannerBatch('seasonal_replays')
assert.ok(seasonal, 'Missing seasonal_replays')
for (let seed = 0; seed < 40; seed++) {
  const size = seed === 39 ? 2500 : 5 + seed * 11
  const benchmark = seed % 3 ? 100 : NaN
  const rows = Array.from({ length: size }, (_, i) => {
    const bonus = i === seed ? 1e10 : i % 7 ? 0 : 1e9
    const damage = (i + seed) % 11 ? ((i * seed) % 5) * 50 : NaN
    const created = i % 4 ? (i % 3) * 1e11 : -1000
    const team = seed % 4 && i % 13 === 0 ? 1 : 0
    return {
      i,
      input: [bonus, damage, created, team],
      damage,
      team,
      score: bonus + (damage || 0) + created / 1e11
    }
  })
  const input = Float64Array.from(rows.flatMap((row) => row.input))
  rows.sort((a, b) => b.score - a.score)
  const best = rows.reduce((a, b) =>
    (Number.isNaN(b.damage) ? -1 : b.damage) >
    (Number.isNaN(a.damage) ? -1 : a.damage)
      ? b
      : a
  )
  assert.deepEqual(
    seasonal(input, benchmark),
    Uint32Array.from([
      ...rows.slice(0, 5).map((row) => row.i),
      (rows.find((row) => row.team) ?? rows[0]).i,
      best.i,
      rows.filter((row) => row.damage > benchmark).length
    ])
  )
}

const strength = plannerBatch('progression_strength')
assert.ok(strength, 'Missing progression_strength')
{
  const gates = [
    [12, 15, 18, 30, 42, 50],
    [15, 18, 18, 36, 50, 55]
  ]
  const units = [],
    offsets = [0],
    levels = [],
    rows = []
  for (const machine of [0, 1]) {
    for (const rank of [NaN, 11.99, 12, 15, 18]) {
      for (const abilities of [
        [],
        [30],
        [30, 30],
        [42, 50],
        [50, 50, 1],
        [55, 55],
        [55, 49.99],
        [36, 36]
      ]) {
        units.push(machine, rank)
        levels.push(...abilities)
        offsets.push(levels.length)
        rows.push({ machine, rank, abilities })
      }
    }
  }
  const expected = gates.flatMap((g) =>
    rows.map(({ machine, rank, abilities }) => {
      if (machine ? !abilities.length : !Number.isFinite(rank)) return 0
      if (!machine && abilities.length < 2) return 1
      const level = Math.min(...(machine ? abilities.slice(0, 2) : abilities))
      if ((!machine && rank < g[0]) || level < g[3]) return 1
      if ((!machine && rank < g[1]) || level < g[4]) return 2
      if ((!machine && rank < g[2]) || level < g[5]) return 3
      return 4
    })
  )
  assert.deepEqual(
    strength(
      Float64Array.from(units),
      Uint32Array.from(offsets),
      Float64Array.from(levels),
      Float64Array.from(gates.flat())
    ),
    Uint8Array.from(expected)
  )
}

const progressionEdges = plannerBatch('progression_edges')
assert.ok(progressionEdges, 'Missing progression_edges')

function checkProgression(rows, damage) {
  const offsets = [0]
  let comparisons = 0
  const expected = rows.map((row, i) => {
    offsets.push(offsets.at(-1) + row.length)
    for (let j = 0; j < i; j++) {
      if (damage[j] <= damage[i]) continue
      comparisons++
      if (
        row.filter((id) => !rows[j].includes(id)).length === 1 &&
        rows[j].filter((id) => !row.includes(id)).length === 1
      )
        return j + 1
    }
    return 0
  })
  const units = Uint32Array.from(rows.flat())
  assert.deepEqual(
    progressionEdges(
      Uint32Array.from(offsets),
      units,
      Float64Array.from(damage)
    ),
    Uint32Array.from(expected)
  )
  return { comparisons, signatures: units.length }
}

const progressionRows = [[1, 2], [2, 1], [1, 3], [1, 2], [], [1]]
for (let mask = 0; mask < 127; mask++) {
  progressionRows.push(
    [7, 6, 5, 4, 3, 2, 1].filter((id) => mask & (1 << (id - 1)))
  )
}
checkProgression(
  progressionRows,
  progressionRows.map((_, i) => -Math.floor(i / 3))
)
const disjoint = Array.from({ length: 256 }, (_, i) =>
  Array.from({ length: 6 }, (_, j) => 6 * i + j + 1)
)
assert.deepEqual(
  checkProgression(
    disjoint,
    disjoint.map((_, i) => 256 - i)
  ),
  {
    comparisons: 32640,
    signatures: 1536
  }
)
assert.deepEqual(
  progressionEdges(Uint32Array.of(0, 1), Uint32Array.of(0), Float64Array.of(1)),
  new Uint32Array()
)

// Keep the explicit-specifier loader check in the standard CI invocation.
if (!wasmSpecifier) {
  compareProjectionTokens(plannerBatch('projection_tokens'))
  compareBattleRanking(
    plannerBatch('war_battle_ranking'),
    plannerBatch('war_ranking')
  )
  compareCoverage(plannerBatch('roster_coverage'))
  compareSelection(plannerBatch('optimizer_choices'))
  compareRosterGaps(plannerBatch('roster_gaps'))
  compareTrends(plannerBatch('season_trends'))
  comparePrefixes(plannerBatch('roster_prefixes'))
  comparePlayerHistory(plannerBatch('player_history'))
  compareSavedHistory(plannerBatch('saved_history'))
  compareSessions(plannerBatch('season_events'))
  compareSpend(plannerBatch('spend_windows'))
  compareInvestments(
    plannerBatch('investment_scores'),
    plannerBatch('investment_top')
  )
  compareProgressionChoices(plannerBatch('progression_choices'))
  compareReachablePaths(
    plannerBatch('progression_choices'),
    plannerBatch('progression_scores'),
    plannerBatch('progression_paths'),
    progressionEdges
  )
  compareProgressionScores(
    plannerBatch('progression_scores'),
    plannerBatch('progression_overlap')
  )
  const warTeam = plannerBatch('war_team')
  compareWarTeams(warTeam)
  await compareWarReader()
  timeWarTeams(warTeam)
  const signals = plannerBatch('projection_signals')
  const fits = plannerBatch('candidate_fits')
  const encounterMeans = plannerBatch('encounter_means')
  const projections = plannerBatch('encounter_projections')
  const unified = plannerBatch('unified_encounters')
  const hourly = plannerBatch('boss_hourly')
  const loopsBatch = plannerBatch('boss_loops')
  const historyBatch = plannerBatch('historical_performance')
  const lineupGroups = plannerBatch('lineup_groups')
  const lineupScores = plannerBatch('lineup_scores')
  const lineupRankings = plannerBatch('lineup_rankings')
  const herald = plannerBatch('herald_top')
  const guildReplayBatch = plannerBatch('guild_replay')
  compareOfficerChoices(
    plannerBatch('officer_choices'),
    plannerBatch('lineup_missing')
  )
  registerWasmSolver(null)
  compareBossHourly(hourly)
  registerWasmSolver(null)
  compareBossLoops(loopsBatch)
  registerWasmSolver(null)
  compareHistory(historyBatch)
  compareLineupReports(lineupGroups, lineupScores, lineupRankings)
  registerWasmSolver(null)
  compareHerald(herald)
  registerWasmSolver(null)
  compareGuildReplay(guildReplayBatch)
  registerWasmSolver(null)
  compareEncounterMeans(encounterMeans, projections, unified)
  compareProjection(signals, fits)
  registerWasmSolver(null)
  const explicitSpecifier = new URL(
    '../rust/pkg/solver_core.js',
    import.meta.url
  )
  assert.equal(await initWasmSolver(explicitSpecifier.href), true)
}

{
  const ranking = plannerBatch('war_ranking')
  assert.ok(ranking, 'Missing war_ranking')
  // Independent exhaustive reference: try each distinct lower threshold,
  // count the rows above it and find the smallest value on that side.
  function referenceCap(values) {
    const positive = values.filter((n) => n > 0)
    if (positive.length < 5) return Infinity
    const candidates = []
    for (const lower of new Set(positive)) {
      const above = positive.filter((n) => n > lower)
      if (!above.length || above.length / positive.length > 0.4) continue
      const upper = Math.min(...above)
      if (upper >= 5000 && upper / lower > 3)
        candidates.push({ lower, ratio: upper / lower })
    }
    const best = candidates.sort(
      (a, b) => b.ratio - a.ratio || a.lower - b.lower
    )[0]
    if (!best) return Infinity
    return best.lower % 25 === 1 ? best.lower - 1 : best.lower
  }
  let state = 67
  const random = (n) => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0
    return (state >>> 8) % n
  }
  for (let trial = 0; trial < 100; trial++) {
    const groups = [
      [50, 100, 126, 5000, 5000],
      [2000, 2000, 2000, 6000, 6000],
      [25, 50, 1250, 5000, 20000],
      [100, 125, 150, 5000, 0, -3],
      [100, 125, 150, 4999, 4999],
      [50, 100, 5000, 5000, 5000],
      Array.from({ length: 40 }, () =>
        random(5) ? random(60) * 25 + random(2) : 5000 + random(20000)
      )
    ]
    const rows = groups.flatMap((values, war) =>
      values.map((score) => {
        const kind = random(7)
        const multiplier = [1.125, 2.35, 1, 1.25, 0, 0, 0][kind]
        return { war, score, player: random(4), kind, multiplier }
      })
    )
    const caps = groups.map(referenceCap)
    const expected = [0, 1, 2, 3].flatMap((p) => {
      const personal = rows.filter((r) => r.player === p)
      return [
        personal.reduce((sum, r) => sum + Math.min(r.score, caps[r.war]), 0),
        personal
          .filter((r) => r.kind < 4)
          .reduce((sum, r) => Math.round((sum + r.multiplier) * 100) / 100, 0),
        ...Array.from(
          { length: 7 },
          (_, kind) => personal.filter((r) => r.kind === kind).length
        )
      ]
    })
    assert.deepEqual(
      [
        ...ranking(
          Uint32Array.from(rows.flatMap((r) => [r.war, r.player, r.kind])),
          Float64Array.from(rows.flatMap((r) => [r.score, r.multiplier])),
          groups.length,
          4
        )
      ],
      expected
    )
  }
}

{
  const weekly = plannerBatch('weekly_improvement')
  assert.ok(weekly, 'Missing weekly_improvement')
  const cutoff = Date.parse('2025-01-08T00:00:00Z')
  const attacks = Array.from({ length: 4800 }, (_, i) => ({
    displayName: 'Member ' + (i % 30),
    Name: 'Boss ' + (Math.floor(i / 30) % 4),
    rarity: null,
    set: null,
    damageDealt: i < 2400 ? 100 : 104 + (i % 3),
    startedOn: new Date(cutoff - Number(i < 2400)).toISOString()
  }))
  const expected = weeklyImprovement(attacks, cutoff)
  assert.equal(expected, 10)
  let calls = 0
  let observed
  const actual = weeklyImprovement(attacks, cutoff, (...args) => {
    calls++
    const flags = weekly(...args)
    observed = flags
    return flags
  })
  assert.equal(calls, 1)
  assert.deepEqual(
    observed,
    Uint8Array.from({ length: 120 }, (_, i) => Number(i % 3 === 2))
  )
  assert.equal(actual, expected)
  assert.deepEqual(
    weekly(Float64Array.of(0, 0, 100, 0, 0, 100, 0, 1, 106, 0, 1, 106), 1, 1),
    Uint8Array.of(1)
  )
}

console.log(
  `solver-core WASM parity verified across ${cases.length} solver and ${reservationCases} reservation cases via ${wasmSpecifier ?? 'the Node planning initializer'}`
)

{
  const { weightedTargets } =
    await import('../../../app/lib/guild-trends/weighted-targets.ts')
  const { aggregateByPlayer } =
    await import('../../../app/lib/boss-assignments/performance-leaderboard-aggregate.ts')
  const batch = plannerBatch('target_scores')
  assert.ok(batch)
  const data = Object.fromEntries(
    Array.from({ length: 32 }, (_, i) => [
      'member' + i,
      Object.fromEntries(
        Array.from({ length: 64 }, (_, j) => [
          'target' + j,
          {
            playerId: ' member' + i + ' ',
            tokensSpent: j % 5,
            score: i === 0 ? null : j % 7 === 0 ? NaN : j / 11,
            expectedTokens: 1,
            expectedDamage: j % 4 ? 10 : null,
            tier: 'per_boss'
          }
        ])
      )
    ])
  )
  const start = performance.now()
  const scores = await weightedTargets(data, async () => batch)
  const elapsed = performance.now() - start
  assert.deepEqual(
    scores,
    aggregateByPlayer(data).map(
      ({ playerId, playerKey, playerName, weightedScore }) => ({
        playerId,
        playerKey,
        playerName,
        weightedScore
      })
    )
  )
  console.log(
    '2048 target scores including packing and player lookup (ms)',
    elapsed
  )
  const briefing = plannerBatch('briefing_targets')
  assert.ok(briefing)
  await compareBriefing(briefing)
  const seasons = plannerBatch('season_scores')
  assert.ok(seasons)
  assert.deepEqual(
    seasons(
      Uint32Array.of(1, 1),
      Float64Array.of(20, 2, 8, 12, 3, 10, 1, 0, 5, 0),
      Float64Array.of(9, 10, 12)
    ),
    Float64Array.of(4, 31.25, 42, 4, 32, 3, 0, 0, 10, 1, 10, 1)
  )
}
compareReliability(reliability)
compareAtlasCells(atlasCells)
compareAtlasBest(atlasBest)
compareBossRanking(atlasRank)
compareWarActivity(warActivity)
async function compareBriefing(batch) {
  assert.deepEqual(
    batch(Uint32Array.of(3, 0), Float64Array.of(0, NaN, 0, 0, 2, 1)),
    Float64Array.of(2, 1, 1, 2, 0, 0, -1, -1)
  )
  const { briefingTargets } =
    await import('../../../app/lib/officer-briefing/briefing-targets.ts')
  for (const count of [16, 64]) {
    const members = Array.from({ length: 32 }, (_, i) => ({
      displayName: 'member' + i
    }))
    const data = Object.fromEntries(
      members.map(({ displayName }, i) => [
        displayName,
        Object.fromEntries(
          Array.from({ length: count }, (_, j) => [
            'target' + ((j + i) % count) + '_L1',
            {
              displayName,
              tokensSpent: j % 5,
              score: i === 0 || j % 7 === 0 ? null : (j % 13) / 11,
              expectedTokens: 1,
              expectedDamage: j % 4 ? 10 : null,
              tier: 'per_boss',
              encounterId: j % 3
            }
          ])
        )
      ])
    )
    let calls = 0
    const run =
      async () =>
      (...args) => {
        calls++
        return batch(...args)
      }
    const scalar = undefined
    const expected = await briefingTargets(members, data, scalar)
    const actual = await briefingTargets(members, data, run)
    assert.equal(calls, 1)
    assert.deepEqual(actual, expected)
    const measure = async (load) => {
      const samples = []
      for (let i = -10; i < 51; i++) {
        const start = performance.now()
        const result = await briefingTargets(members, data, load)
        for (const member of members) assert.ok(result.get(member.displayName))
        if (i >= 0) samples.push(performance.now() - start)
      }
      return samples.sort((a, b) => a - b)[25]
    }
    console.log(
      count * 32,
      'briefing targets including packing and lookup, median ms',
      {
        scalar: await measure(scalar),
        wasm: await measure(run)
      }
    )
  }
}

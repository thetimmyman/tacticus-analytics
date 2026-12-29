import { plannerBatch } from '../../../../../packages/solver-core/src/wasmLoader.ts'
import { nextStage } from '../../progression-config-shared.ts'
import type {
  planSeason,
  PlannerPlayer,
  EncounterId,
  EncounterState
} from '../planner-engine'
import type {
  StrategyMemberContribution,
  StrategyPlanSummary
} from '../roster-strategy-core'

type Season = Omit<Parameters<typeof planSeason>[0], 'players'>
type Prepared = Pick<PlannerPlayer, 'tokenState' | 'seasonSpent'> & {
  sessionsAt: readonly number[]
  capacity: number
}
const ids: EncounterId[] = [0, 1, 2]
const width = 9

type Member = Pick<PlannerPlayer, 'playerId' | 'displayName'>
type Projector = { season: Season; preparedFor: (id: string) => Prepared }
type Rosters = { playerId: string }[][]

function indexRosters(rosters: Rosters) {
  const unique = new Set<string>()
  for (const roster of rosters)
    for (const member of roster) unique.add(member.playerId)
  const names = [...unique].sort((a, b) => a.localeCompare(b))
  // Stable sort ties between different spellings depend on each roster's order.
  if (names.some((name, i) => i > 0 && name.localeCompare(names[i - 1]!) === 0))
    return null
  const index = new Map(names.map((id, i) => [id, i]))
  const groups = rosters.map((row) => row.map((p) => index.get(p.playerId)!))
  if (groups.some((row) => new Set(row).size !== row.length)) return null
  return { names, groups }
}

export function packSeason(
  season: Season,
  rosters: Rosters,
  prepare: (id: string) => Prepared
) {
  try {
    const index = indexRosters(rosters)
    return index && packIndexedSeason(season, index, index.names.map(prepare))
  } catch {
    return null
  }
}

// Only numeric indices cross the boundary, including the distinct snapshot
// stage whose boss names and HP can differ from the templates.
function packIndexedSeason(
  season: Season,
  { names, groups }: NonNullable<ReturnType<typeof indexRosters>>,
  prepared: Prepared[],
  shared?: {
    firstSeason: boolean
    active: Set<number>
  }
) {
  const {
    options,
    initialRaidState: initial,
    progressionConfig: config
  } = season
  const { snapshotAt, seasonEndAt, stamina } = options
  if (
    stamina.amountPerTick !== 1 ||
    !options.seasonMaxTokens ||
    seasonEndAt < snapshotAt
  )
    return null
  // Nonfinite clocks would serialize as null, which starts a different timer.
  if (
    prepared.some(
      ({ tokenState }) =>
        tokenState.nextRegenAt !== null &&
        !Number.isSafeInteger(tokenState.nextRegenAt)
    )
  )
    return null
  const templates = new Map(season.stageTemplates.map((t) => [t.stageCode, t]))
  const stages = [initial, ...templates.values()]
  const positions = new Map(
    [...templates.keys()].map((code, i) => [code, i + 1])
  )
  const edges = stages.map(({ stageCode }) =>
    [0, 1].map((loop) => {
      const sequence = loop ? config.loopSequence : config.firstPassSequence
      if (!sequence.includes(stageCode)) return null
      const next = nextStage(config, stageCode, loop)
      return [positions.get(next.stageCode) ?? 0, next.wrapsLoop]
    })
  )
  const hp = stages.map((stage, i) =>
    ids.map((id) =>
      stage.encounters[id].maxHp > 0
        ? i === 0
          ? initial.encounters[id].remainingHp
          : stage.encounters[id].maxHp
        : 0
    )
  )
  // Snapshot and template encounters can share a damage estimate, but
  // never share HP. Rebuild the target index for each season snapshot.
  const targets: EncounterState[] = []
  const byTarget = new Map<string, number>()
  const slots = stages.map((stage, s) =>
    ids.map((id) => {
      if (hp[s]![id]! <= 0) return -1
      const encounter =
        s === 0
          ? initial.encounters[id]
          : {
              ...stage.encounters[id],
              stageCode: stage.stageCode,
              encounterId: id,
              loopIndex: 0,
              remainingHp: stage.encounters[id].maxHp
            }
      const key = JSON.stringify([
        encounter.stageCode,
        encounter.encounterId,
        encounter.bossName
      ])
      const prior = byTarget.get(key)
      if (prior !== undefined) return prior
      const slot = targets.length
      byTarget.set(key, slot)
      targets.push(encounter)
      return slot
    })
  )
  const events: number[][] = []
  const first: [number, number][] = []
  let included = 0
  const players = prepared.map((p, i) => {
    const times: number[] = []
    let earliest = seasonEndAt
    for (const raw of p.sessionsAt) {
      const at = Math.trunc(raw)
      if (at >= snapshotAt && at < seasonEndAt) {
        times.push(at)
        earliest = Math.min(earliest, at)
      }
    }
    included += times.length
    if (shared) {
      if (times.length && !shared.active.has(i)) first.push([earliest, i])
    } else {
      times.sort((a, b) => a - b)
      times.forEach((at, j) =>
        events.push([at, i, times[j + 1] ?? seasonEndAt])
      )
    }
    const values = targets.map((encounter) =>
      Math.max(0, season.estimateDamage({ playerId: names[i]!, encounter }))
    )
    return {
      sessions: shared ? times : undefined,
      available: Math.max(
        0,
        Math.min(stamina.max, Math.floor(p.tokenState.available))
      ),
      next: p.tokenState.nextRegenAt,
      spent: Math.max(0, Math.trunc(p.seasonSpent ?? 0)),
      damage: slots.map((row) =>
        row.map((slot) => (slot < 0 ? 0 : values[slot]!))
      )
    }
  })
  // Preserve first session order for tied contributions, including zero spends.
  if (shared) {
    first.sort((a, b) => a[0] - b[0])
    for (const [, id] of first) shared.active.add(id)
  } else events.sort((a, b) => a[0]! - b[0]! || a[1]! - b[1]!)
  const input = JSON.stringify({
    players,
    groups: shared && !shared.firstSeason ? [] : groups,
    events,
    hp,
    edges,
    start: snapshotAt,
    end: seasonEndAt,
    max: stamina.max,
    tick: stamina.regenerationSeconds * 1000,
    cap: options.seasonMaxTokens,
    mult: options.optionalSpendMinHpMultiplier,
    looping: initial.loopIndex !== 0
  })
  return {
    input,
    included,
    groups,
    stages,
    prepared,
    initial,
    names,
    events,
    cap: options.seasonMaxTokens
  }
}

export function batchSummaries(
  season: Season,
  guildCode: string,
  rosters: Rosters,
  prepare: (id: string) => Prepared
): StrategyPlanSummary[] | null {
  const run = plannerBatch('roster_summaries')
  if (!run || !rosters.length) return null
  const packed = packSeason(season, rosters, prepare)
  if (!packed) return null
  try {
    return decodeSummaries(guildCode, packed, run(packed.input))
  } catch {
    return null
  }
}

type Packed = NonNullable<ReturnType<typeof packSeason>>
function decodeSummaries(
  guildCode: string,
  packed: Packed,
  output: Float64Array
) {
  const { groups, stages, prepared, initial, cap } = packed
  if (
    !(output instanceof Float64Array) ||
    output.length !== width * groups.length ||
    !output.every((n) => Number.isFinite(n) && n >= 0)
  )
    return null
  const results: StrategyPlanSummary[] = []
  for (const [i, row] of groups.entries()) {
    const offset = i * width
    const tokensSpent = output[offset]!
    const tokensHeld = output[offset + 1]!
    const wastedTokens = output[offset + 2]!
    const bossesDefeated = output[offset + 3]!
    const loopAdvances = output[offset + 4]!
    const stage = output[offset + 5]!
    const applied = output[offset + 6]!
    const expected = output[offset + 7]!
    const overkill = output[offset + 8]!
    if (
      ![
        tokensSpent,
        tokensHeld,
        wastedTokens,
        bossesDefeated,
        loopAdvances,
        stage
      ].every(Number.isSafeInteger) ||
      !stages[stage] ||
      loopAdvances > bossesDefeated ||
      tokensSpent > row.length * cap ||
      applied > expected
    )
      return null
    results.push({
      guildCode,
      memberCount: row.length,
      tokensSpent,
      tokensHeld,
      wastedTokens,
      bossesDefeated,
      loopAdvances,
      appliedDamage: Math.round(applied),
      expectedDamage: Math.round(expected),
      overkillDamage: Math.round(overkill),
      tokenEfficiency: tokensSpent ? Math.round(applied / tokensSpent) : 0,
      finalStageCode: stages[stage]!.stageCode,
      finalLoopIndex: initial.loopIndex + loopAdvances,
      tokensRemainingSpendable: Math.round(
        row.reduce((sum, id) => sum + prepared[id]!.capacity, 0)
      )
    })
  }
  return results
}

// A full projection needs only season summaries and raw player totals.
// Keep names and locale-sensitive ranking on the caller's side.
export function batchProjection(
  projectors: Projector[],
  guildCode: string,
  members: Member[]
) {
  return batchScenarios(projectors, guildCode, [members], [])?.full[0] ?? null
}

// The first one or two groups need complete projections. The optimizer only
// consumes summaries. Never reuse a packed season across calls or guilds.
export function batchScenarios(
  projectors: Projector[],
  guildCode: string,
  detailed: Member[][],
  alternatives: Member[][]
) {
  const combined = detailed.length + alternatives.length > 1
  const run = combined
    ? plannerBatch('roster_scenarios')
    : plannerBatch('roster_projection')
  if (
    !run ||
    !detailed.length ||
    detailed.length > 2 ||
    alternatives.length > 144 ||
    projectors.length > 5
  )
    return null
  try {
    const rosters = [...detailed, ...alternatives]
    const index = indexRosters(rosters)
    if (!index || index.names.length > 1024) return null
    let count = 0
    const inputs = projectors.map(({ season, preparedFor }) => {
      const prepared = index.names.map(preparedFor)
      for (const player of prepared) count += player.sessionsAt.length
      return { season, prepared }
    })
    if (count < 256 || count > 200_000) return null
    const seasons: Packed[] = []
    const active = new Set<number>()
    let included = 0
    for (const { season, prepared } of inputs) {
      const packed = packIndexedSeason(
        season,
        index,
        prepared,
        combined ? { firstSeason: !seasons.length, active } : undefined
      )
      if (!packed) return null
      seasons.push(packed)
      included += packed.included
      // Match Map insertion order even for equal display names and zero spends.
      for (const event of packed.events) active.add(event[1]!)
    }
    if (included < 256) return null
    const input = '[' + seasons.map((s) => s.input).join(',') + ']'
    const output = run(input, detailed.length)
    const stride = width * rosters.length
    const offset = stride * seasons.length
    const columns = 3 * index.names.length
    if (
      !(output instanceof Float64Array) ||
      output.length !== offset + columns * detailed.length
    )
      return null
    const summaries = rosters.map((): StrategyPlanSummary[] => [])
    for (const [i, packed] of seasons.entries()) {
      const rows = decodeSummaries(
        guildCode,
        packed,
        output.subarray(i * stride, (i + 1) * stride)
      )
      if (!rows) return null
      for (const [j, row] of rows.entries()) summaries[j]!.push(row)
    }
    const full = []
    for (const [i, members] of detailed.entries()) {
      const totals = output.subarray(
        offset + i * columns,
        offset + (i + 1) * columns
      )
      const contributions = decodeContributions(
        members,
        index.names,
        active,
        totals,
        summaries[i]!
      )
      if (!contributions) return null
      full.push({ summaries: summaries[i]!, contributions })
    }
    return { full, alternatives: summaries.slice(detailed.length) }
  } catch {
    return null
  }
}

function decodeContributions(
  members: Member[],
  names: string[],
  active: Set<number>,
  output: Float64Array,
  summaries: StrategyPlanSummary[]
) {
  let spent = summaries.reduce((sum, row) => sum + row.tokensSpent, 0)
  const byId = new Map(members.map((m) => [m.playerId, m.displayName]))
  const contributions: StrategyMemberContribution[] = []
  for (let i = 0; i < names.length; i++) {
    if (
      (!active.has(i) || !byId.has(names[i]!)) &&
      (output[3 * i] !== 0 ||
        output[3 * i + 1] !== 0 ||
        output[3 * i + 2] !== 0)
    )
      return null
  }
  for (const index of active) {
    const playerId = names[index]!
    if (!byId.has(playerId)) continue
    const k = 3 * index
    const tokensSpent = output[k]!,
      appliedDamage = output[k + 1]!,
      expectedDamage = output[k + 2]!
    if (
      !Number.isSafeInteger(tokensSpent) ||
      tokensSpent < 0 ||
      !Number.isFinite(expectedDamage) ||
      !(appliedDamage >= 0 && appliedDamage <= expectedDamage) ||
      (tokensSpent === 0 ? expectedDamage !== 0 : appliedDamage === 0)
    )
      return null
    const name = byId.get(playerId)
    spent -= tokensSpent
    contributions.push({
      playerId,
      displayName: typeof name === 'string' && name.trim() ? name : playerId,
      tokensSpent,
      appliedDamage,
      expectedDamage,
      tokenEfficiency: 0
    })
  }
  return spent === 0 ? contributions : null
}

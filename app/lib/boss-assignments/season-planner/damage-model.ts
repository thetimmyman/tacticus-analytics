import { batchEncounterMeans } from './encounter-means'
import { plannerBatch } from '@tacticus/solver-core/wasmLoader'
import { normalizeBossKey } from '@/app/lib/utils/bossNames'
import { deriveStageCodeFromSetAndRarity } from '@/app/lib/boss-assignments/season-planner/snapshot-logic'

export interface DamageRecord {
  playerId: string
  bossName: string
  encounterId: number
  rarity: string | null
  set: number | null
  startedOn: string
  startedMs?: number
  damageDealt: number
}

export type DamageTargetKey = string

export interface DamageEstimate {
  // Never default null: a synthesized value leaks into the guild mean and solver capacity.
  expectedDamage: number | null
  sampleCount: number
  confidence: 'high' | 'medium' | 'low'
  source: 'player_target' | 'player_overall' | 'guild_target' | 'no_signal'
}

export interface DamageModelOptions {
  referenceAt: string
  halfLifeDays: number
  minHighConfidenceSamples: number
  minMediumConfidenceSamples: number
}

export interface DamageModel {
  options: DamageModelOptions
  byPlayerTarget: Map<
    string,
    Map<DamageTargetKey, { expectedDamage: number; sampleCount: number }>
  >
  byPlayerOverall: Map<string, { expectedDamage: number; sampleCount: number }>
  byGuildTarget: Map<
    DamageTargetKey,
    { expectedDamage: number; sampleCount: number }
  >
}

const MS_PER_DAY = 86_400_000

const toNonNegative = (value: unknown): number => {
  if (typeof value !== 'number' || !Number.isFinite(value)) return 0
  return Math.max(0, value)
}

const parseTimestamp = (value: string): number | null => {
  const date = new Date(value)
  const ms = date.getTime()
  return Number.isFinite(ms) ? ms : null
}

const normalizeEncounterBossKey = (bossName: string): string => {
  const normalized = normalizeBossKey(bossName)
  return normalized || bossName.replace(/[^a-zA-Z0-9]/g, '').toLowerCase()
}

export function makeDamageTargetKey(args: {
  bossName: string
  stageCode: string
  encounterId: number
}): DamageTargetKey {
  const bossKey = normalizeEncounterBossKey(args.bossName)
  return `${bossKey}|${args.stageCode}|${Math.trunc(args.encounterId)}`
}

const recencyWeight = (ageDays: number, halfLifeDays: number): number => {
  if (halfLifeDays <= 0) return 1
  return Math.pow(0.5, ageDays / halfLifeDays)
}

interface Group {
  count: number
  maxDamage: number
  sum: number
  weight: number
}

function accumulate(group: Group, weighted: number, weight: number) {
  group.sum += weighted
  group.weight += weight
}

function aggregate(rows: Float64Array, groups: Group[]) {
  try {
    const result = plannerBatch('aggregate_damage')?.(rows, groups.length)
    if (
      !(result instanceof Float64Array) ||
      result.length !== groups.length * 2
    )
      return null
    for (const [i, group] of groups.entries()) {
      const mean = result[2 * i]!
      if (
        !Number.isFinite(mean) ||
        mean < 0 ||
        mean > group.maxDamage * (1 + Number.EPSILON * group.count * 4) ||
        (mean === 0 && group.maxDamage > 0) ||
        result[2 * i + 1] !== group.count
      )
        return null
    }
    return result
  } catch {
    return null
  }
}

const buildConfidence = (
  sampleCount: number,
  options: DamageModelOptions
): DamageEstimate['confidence'] => {
  if (sampleCount >= options.minHighConfidenceSamples) return 'high'
  if (sampleCount >= options.minMediumConfidenceSamples) return 'medium'
  return 'low'
}

export const DEFAULT_DAMAGE_MODEL_OPTIONS: DamageModelOptions = {
  referenceAt: new Date().toISOString(),
  halfLifeDays: 21,
  minHighConfidenceSamples: 5,
  minMediumConfidenceSamples: 2
}

/** Fallback divisor for display estimates; 0 renders every stage 'hard' with 0 tokens. */
export function computeMeanDamagePerBattle(
  records: ReadonlyArray<Pick<DamageRecord, 'damageDealt'>>
): number {
  if (records.length === 0) return 0
  return records.reduce((sum, r) => sum + r.damageDealt, 0) / records.length
}

export function buildDamageModel(
  records: DamageRecord[],
  options: Partial<DamageModelOptions> = {}
): DamageModel {
  const resolved: DamageModelOptions = {
    ...DEFAULT_DAMAGE_MODEL_OPTIONS,
    ...options,
    referenceAt: options.referenceAt ?? DEFAULT_DAMAGE_MODEL_OPTIONS.referenceAt
  }

  const referenceMs = parseTimestamp(resolved.referenceAt) ?? Date.now()

  const targets = new Map<string, Map<string, number>>()
  const overall = new Map<string, number>()
  const guild = new Map<string, number>()
  const groups: Group[] = []
  // Bound optional scratch space even for sparse, mostly rejected histories.
  const rows =
    records.length &&
    records.length <= 200_000 &&
    plannerBatch('aggregate_damage')
      ? new Float64Array(records.length * 5)
      : null
  let offset = 0

  function intern(
    map: Map<string, number>,
    key: string,
    contributingDamage: number
  ) {
    let index = map.get(key)
    if (index === undefined) {
      index = groups.length
      map.set(key, index)
      groups.push({ count: 0, maxDamage: 0, sum: 0, weight: 0 })
    }
    const group = groups[index]!
    group.count++
    group.maxDamage = Math.max(group.maxDamage, contributingDamage)
    return index
  }

  for (const record of records) {
    if (!record?.playerId) continue
    if (!record?.bossName) continue

    const atMs = record.startedMs ?? parseTimestamp(record.startedOn)
    if (!atMs) continue

    const damage = toNonNegative(record.damageDealt)
    if (damage <= 0) continue

    const stageCode =
      record.rarity && typeof record.set === 'number'
        ? deriveStageCodeFromSetAndRarity(record.set, record.rarity)
        : 'Unknown'

    const targetKey = makeDamageTargetKey({
      bossName: record.bossName,
      stageCode,
      encounterId: record.encounterId
    })

    let playerTargets = targets.get(record.playerId)
    if (!playerTargets) {
      playerTargets = new Map()
      targets.set(record.playerId, playerTargets)
    }
    const weight = recencyWeight(
      Math.max(0, (referenceMs - atMs) / MS_PER_DAY),
      resolved.halfLifeDays
    )
    const contributing = weight > 0 ? damage : 0
    const target = intern(playerTargets, targetKey, contributing)
    const player = intern(overall, record.playerId, contributing)
    const boss = intern(guild, targetKey, contributing)
    if (rows) {
      rows[offset++] = damage
      rows[offset++] = weight
      rows[offset++] = target
      rows[offset++] = player
      rows[offset++] = boss
    } else {
      const weighted = damage * weight
      accumulate(groups[target]!, weighted, weight)
      accumulate(groups[player]!, weighted, weight)
      accumulate(groups[boss]!, weighted, weight)
    }
  }

  const result =
    rows && offset ? aggregate(rows.subarray(0, offset), groups) : null
  if (rows && !result) {
    for (let i = 0; i < offset; i += 5) {
      const weight = rows[i + 1]!
      const weighted = rows[i]! * weight
      for (let j = i + 2; j < i + 5; j++)
        accumulate(groups[rows[j]!]!, weighted, weight)
    }
  }

  function materialize(indices: Map<string, number>) {
    const stats: DamageModel['byPlayerOverall'] = new Map()
    for (const [key, index] of indices) {
      const group = groups[index]!
      const expectedDamage = result
        ? result[2 * index]!
        : group.weight > 0
          ? group.sum / group.weight
          : 0
      stats.set(key, { expectedDamage, sampleCount: group.count })
    }
    return stats
  }
  const byPlayerTarget: DamageModel['byPlayerTarget'] = new Map()
  for (const [player, indices] of targets)
    byPlayerTarget.set(player, materialize(indices))
  const byPlayerOverall = materialize(overall)
  const byGuildTarget = materialize(guild)

  return { options: resolved, byPlayerTarget, byPlayerOverall, byGuildTarget }
}

export function estimateDamage(
  model: DamageModel,
  args: {
    playerId: string
    bossName: string
    stageCode: string
    encounterId: number
  }
): DamageEstimate {
  const targetKey = makeDamageTargetKey({
    bossName: args.bossName,
    stageCode: args.stageCode,
    encounterId: args.encounterId
  })

  const playerTargets = model.byPlayerTarget.get(args.playerId)
  const playerTarget = playerTargets?.get(targetKey)
  if (playerTarget && playerTarget.expectedDamage > 0) {
    return {
      expectedDamage: playerTarget.expectedDamage,
      sampleCount: playerTarget.sampleCount,
      confidence: buildConfidence(playerTarget.sampleCount, model.options),
      source: 'player_target'
    }
  }

  const playerOverall = model.byPlayerOverall.get(args.playerId)
  if (playerOverall && playerOverall.expectedDamage > 0) {
    return {
      expectedDamage: playerOverall.expectedDamage,
      sampleCount: playerOverall.sampleCount,
      confidence: buildConfidence(playerOverall.sampleCount, model.options),
      source: 'player_overall'
    }
  }

  const guildTarget = model.byGuildTarget.get(targetKey)
  if (guildTarget && guildTarget.expectedDamage > 0) {
    return {
      expectedDamage: guildTarget.expectedDamage,
      sampleCount: guildTarget.sampleCount,
      confidence: buildConfidence(guildTarget.sampleCount, model.options),
      source: 'guild_target'
    }
  }

  return {
    expectedDamage: null,
    sampleCount: 0,
    confidence: 'low',
    source: 'no_signal'
  }
}

/** Per-encounter divisor, so a strong main does not bias its prime; null when no signal. */
export function computeRosterEncounterDamagePerToken(
  model: DamageModel,
  rosterPlayerIds: readonly string[],
  target: { stageCode: string; encounterId: number; bossName: string }
): number | null {
  let sum = 0
  let count = 0
  for (const playerId of rosterPlayerIds) {
    const estimate = estimateDamage(model, {
      playerId,
      bossName: target.bossName,
      stageCode: target.stageCode,
      encounterId: target.encounterId
    })
    if (estimate.expectedDamage != null && estimate.expectedDamage > 0) {
      sum += estimate.expectedDamage
      count += 1
    }
  }

  return count > 0 ? sum / count : null
}

type Target = Parameters<typeof makeDamageTargetKey>[0]
type Lookup = (id: string, target: Target) => number | undefined

/** Share only this plan's projected damage between sequence budgets and attacks. */
export function seasonDamage(model: DamageModel, roster: readonly string[]) {
  let lookup: Lookup | undefined
  return {
    encounterMeans(targets: readonly Target[]) {
      lookup = undefined
      return rosterEncounterMeans(model, roster, targets, (index) => {
        lookup = index
      })
    },
    estimateDamage({
      playerId,
      encounter
    }: {
      playerId: string
      encounter: Target
    }) {
      return (
        lookup?.(playerId, encounter) ??
        estimateDamage(model, { ...encounter, playerId }).expectedDamage ??
        0
      )
    }
  }
}

/** Collapse repeated loops by normalized target, retaining roster order and multiplicity. */
export function rosterEncounterMeans(
  model: DamageModel,
  roster: readonly string[],
  targets: readonly Target[],
  retain?: (index: Lookup) => void
): (number | null)[] {
  return batchEncounterMeans(
    model,
    roster,
    targets,
    makeDamageTargetKey,
    (target) => computeRosterEncounterDamagePerToken(model, roster, target),
    retain
  )
}

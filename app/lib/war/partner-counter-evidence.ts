import { createHash } from 'node:crypto'
import { appCache } from '@tacticus/app-core/app-cache'
import { z } from 'zod'
import { callGlobalWarMetaRpc } from '@/app/api/wars/analytics/_global-meta-rpc'
import { serviceDb } from '@/app/lib/db'

const count = z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER)
const counts = z
  .object({ attempts: count, captures: count })
  .refine((v) => v.captures <= v.attempts)
const points = z.object({
  sum: z.number().finite().nonnegative(),
  count,
  average: z.number().finite().min(0).max(1600).nullable(),
  excludedOutOfRange: count
})
const tier = z
  .object({
    sharedDefenders: z.union([z.literal(3), z.literal(4), z.literal(5)]),
    attempts: count,
    captures: count,
    warCount: count,
    battlefield: z.object({ same: counts, other: counts, unknown: counts }),
    board: z.object({
      same: counts,
      other: counts,
      unknown: counts,
      conflictExcluded: count
    }),
    recordedPoints: points,
    firstSeen: z.null(),
    lastSeen: z.null()
  })
  .refine(
    (v) =>
      v.attempts > 0 &&
      v.captures <= v.attempts &&
      v.warCount <= v.attempts &&
      v.recordedPoints.count <= v.attempts &&
      v.battlefield.same.attempts +
        v.battlefield.other.attempts +
        v.battlefield.unknown.attempts ===
        v.attempts &&
      // conflictExcluded counts battles left OUT of attempts (the evidence
      // function drops board-conflict rows), so it is not part of this sum.
      v.board.same.attempts +
        v.board.other.attempts +
        v.board.unknown.attempts ===
        v.attempts
  )

const fuzzyCandidateSchema = z
  .object({
    attackerHeroes: z
      .array(z.string().min(1).max(128))
      .length(5)
      .refine((v) => new Set(v).size === 5),
    machineOfWar: z.object({
      state: z.enum(['known', 'unknown', 'multiple', 'mixed']),
      id: z.string().nullable(),
      unknownObservations: count
    }),
    machineOfWarVariants: z.array(z.string()).max(64),
    totals: z.object({ attempts: count, captures: count, warCount: count }),
    similarity: z.array(tier).min(1).max(3),
    rankContext: z.object({
      knownRankSamples: count,
      averageWeakestAttackerRank: z.number().finite().min(0).max(23).nullable(),
      lowestWeakestAttackerRank: z.number().int().min(0).max(23).nullable()
    }),
    firstSeen: z.null(),
    lastSeen: z.null()
  })
  .refine(
    (v) =>
      new Set(v.similarity.map((t) => t.sharedDefenders)).size ===
        v.similarity.length &&
      v.similarity.reduce((n, t) => n + t.attempts, 0) === v.totals.attempts &&
      v.similarity.reduce((n, t) => n + t.captures, 0) === v.totals.captures &&
      v.totals.warCount > 0 &&
      v.totals.warCount <= v.totals.attempts &&
      v.rankContext.knownRankSamples <= v.totals.attempts
  )

const heroes = z.array(z.string().min(1).max(128)).length(5)
const rawCardBase = z
  .object({
    attackerHeroes: heroes,
    attackerMachineOfWar: z.object({
      state: z.enum(['known', 'unknown']),
      id: z.string().nullable().optional()
    }),
    contextPooled: z.boolean().default(false),
    attempts: count,
    captures: count,
    warCount: count,
    seasons: z.array(z.number().int()),
    firstSeen: z.null(),
    lastSeen: z.null(),
    sharedDefenders: z.union([z.literal(3), z.literal(4), z.literal(5)]),
    defenderHeroes: heroes,
    boardMatch: z.string(),
    defenderMachineOfWarMatch: z.string().optional()
  })
  .refine(
    (card) =>
      card.captures <= card.attempts && card.attempts >= 1 && card.warCount >= 1
  )
const rawCard = rawCardBase.refine(
  (card) => card.attempts >= 5 && card.warCount >= 2
)
const observedCounts = z.object({
  recordedAttempts: count,
  usableAttempts: count,
  captures: count,
  warCount: count
})

const counterRpcSchema = z.object({
  status: z.enum(['ready', 'insufficient_evidence', 'data_unavailable']),
  matchingSummary: z
    .object({
      attempts: count,
      captures: count,
      exactDefenseAttempts: count,
      attackTeams: count
    })
    .refine(
      (value) =>
        value.captures <= value.attempts &&
        value.exactDefenseAttempts <= value.attempts &&
        value.attackTeams <= value.attempts
    )
    .optional(),
  fuzzyCandidates: z.array(fuzzyCandidateSchema).max(200).optional(),
  fuzzyCandidatesTruncated: z.boolean().nullable().optional(),
  queryContext: z.object({
    seasons: z.array(z.number().int()),
    scope: z.literal('all_history')
  }),
  observedCounts: z
    .object({
      sameDefense: observedCounts,
      sameDefenseBoard: observedCounts
    })
    .nullable()
    .optional(),
  coverage: z
    .object({
      rawRows: count,
      deduplicatedEvents: count,
      unknownSeasonEvents: count,
      unknownBattlefieldEvents: count
    })
    .nullable()
    .optional(),
  corpusAsOf: z.null(),
  lowSupportExactBoard: z.array(z.never()).max(0).default([]),
  lowSupportExactDefensePooled: z.array(z.never()).max(0).default([]),
  exactBoard: z.array(rawCard).max(10),
  exactDefensePooled: z.array(rawCard).max(10),
  relatedDefense4: z.array(rawCard).max(10),
  relatedDefense3: z.array(rawCard).max(10),
  excludedCounts: z
    .object({
      unknownOutcome: count.nullable(),
      boardConflict: count.nullable(),
      invalidAttacker: count.nullable(),
      belowSupportAttempts: count.nullable()
    })
    .nullable(),
  limitations: z.array(z.string()).max(30)
})

export type CounterEvidenceArgs = {
  p_defender_heroes: string[]
  p_battlefield_level: number
  p_board_id?: string
  p_defender_mow_id?: string
  p_limit: number
}

export async function loadPartnerCounterEvidence(args: CounterEvidenceArgs) {
  const normalized = {
    ...args,
    p_defender_heroes: [...args.p_defender_heroes].sort()
  }
  const key = `ta:partner-counters:v1:${createHash('sha256').update(JSON.stringify(normalized)).digest('hex')}`
  const cached = counterRpcSchema.safeParse(await appCache.get(key))
  if (cached.success) return cached.data

  // Leave the short lock to expire rather than releasing another pod's lock
  // if the database request runs out of time. This RPC is read-only.
  if (!(await appCache.setNx(`${key}:inflight`, 1, 15))) return null
  const { data, error } = await callGlobalWarMetaRpc<unknown>(
    serviceDb(AbortSignal.timeout(10_000)),
    'get_partner_war_counter_evidence',
    normalized
  )
  if (error) return null
  const parsed = counterRpcSchema.safeParse(data)
  if (!parsed.success) return null
  await appCache.set(
    key,
    parsed.data,
    parsed.data.status === 'data_unavailable' ? 120 : 3600
  )
  return parsed.data
}

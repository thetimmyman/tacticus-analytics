import { z } from 'zod'
import { RARITY_HIERARCHY } from '@tacticus/app-core/rarity-utils'
import { getRankName, resolveRankName } from '@/app/lib/tacticus/ranks'

export const thresholdEndpoint = '/api/admin/global-thresholds'
export const levels = ['Weak', 'Suitable', 'Strong', 'Optimal'] as const
export type Level = (typeof levels)[number]
const ability = z.number().int().min(0).max(60).nullable()
const row = z
  .object({
    id: z.string().min(1),
    rarity: z.enum(RARITY_HIERARCHY),
    strength_level: z.enum(levels),
    min_rank: z.string(),
    min_rank_index: z.number().int().nonnegative(),
    min_ability_active: ability,
    min_ability_passive: ability,
    notes: z.string().nullable(),
    updated_at: z.iso.datetime({ offset: true }).nullable()
  })
  .refine(
    (record) => record.min_rank === resolveRankName(record.min_rank_index)
  )
const list = z.object({ thresholds: z.array(row) })
export type Threshold = z.infer<typeof row>

export function parseThresholds(payload: unknown) {
  const { thresholds } = list.parse(payload)
  const places = new Set(thresholds.map(locationKey))
  if (
    places.size !== thresholds.length ||
    new Set(thresholds.map((item) => item.id)).size !== thresholds.length
  )
    throw Error('Ambiguous thresholds')
  return thresholds
}
export function locationKey(item: Threshold) {
  return item.rarity + ' ' + item.strength_level
}
export function draftOf(item: Threshold) {
  return {
    rank: String(item.min_rank_index),
    active: String(item.min_ability_active ?? ''),
    passive: String(item.min_ability_passive ?? ''),
    notes: item.notes ?? ''
  }
}
export type Draft = ReturnType<typeof draftOf>
export const labels = {
  rank: 'Minimum rank',
  active: 'Active ability',
  passive: 'Passive ability',
  notes: 'Notes'
} as const
const fields = Object.keys(labels) as (keyof Draft)[]
export function changed(original: Threshold, draft: Draft) {
  const before = draftOf(original)
  return fields.filter((key) => before[key] !== draft[key])
}
export function reapply(original: Threshold, draft: Draft, newer: Threshold) {
  const next = draftOf(newer)
  for (const key of changed(original, draft)) next[key] = draft[key]
  return next
}
export function describe(key: keyof Draft, value: string) {
  if (key === 'rank') return getRankName(Number(value))
  if (key === 'notes') return value || 'No notes'
  return value || 'No minimum'
}
export function validate(draft: Draft) {
  for (const key of ['active', 'passive'] as const) {
    const value = draft[key]
    if (value && (!/^\d{1,2}$/.test(value) || Number(value) > 60))
      return {
        field: key,
        message:
          labels[key] +
          ' must be a whole number from 0 to 60. Leave it blank for no minimum.'
      }
  }
  return null
}
export function normalize(draft: Draft) {
  const number = (v: string) => (v ? String(Number(v)) : '')
  return {
    ...draft,
    active: number(draft.active),
    passive: number(draft.passive)
  }
}

type SaveResult =
  | { kind: 'saved'; item: Threshold }
  | { kind: 'changed' | 'rejected' | 'uncertain' }
export async function saveThreshold(
  original: Threshold,
  draft: Draft
): Promise<SaveResult> {
  const controller = new AbortController()
  const timer = window.setTimeout(() => controller.abort(), 15000)
  const rank = Number(draft.rank)
  try {
    const response = await fetch(
      thresholdEndpoint + '/' + encodeURIComponent(original.id),
      {
        method: 'PUT',
        signal: controller.signal,
        headers: {
          'Content-Type': 'application/json',
          'If-Match': JSON.stringify(original.updated_at ?? 'initial')
        },
        body: JSON.stringify({
          min_rank_index: rank,
          min_rank: getRankName(rank),
          min_ability_active: draft.active ? Number(draft.active) : null,
          min_ability_passive: draft.passive ? Number(draft.passive) : null,
          notes:
            draft.notes === (original.notes ?? '')
              ? original.notes
              : draft.notes || null
        })
      }
    )
    if (response.status === 409) return { kind: 'changed' }
    if (!response.ok)
      return {
        kind:
          response.status >= 500 || response.status === 408
            ? 'uncertain'
            : 'rejected'
      }
    const { threshold: item } = z
      .object({ threshold: row })
      .parse(await response.json())
    if (
      controller.signal.aborted ||
      item.id !== original.id ||
      locationKey(item) !== locationKey(original) ||
      !item.updated_at ||
      item.updated_at === original.updated_at ||
      changed(item, draft).length
    )
      return { kind: 'uncertain' }
    return { kind: 'saved', item }
  } catch {
    return { kind: 'uncertain' }
  } finally {
    window.clearTimeout(timer)
  }
}

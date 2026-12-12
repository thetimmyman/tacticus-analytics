import { asEncounterId } from '@/app/lib/boss-ops/identity'
import {
  targetRowKey,
  levelLabel,
  type SlotEntry,
  type TargetRow,
  type MergedRow
} from '@/app/(dashboard)/boss-assignments/targets/model'
import type { EncounterOpsSlice } from '@/app/lib/boss-ops/encounter-ops-merge'

type Encounter = Pick<
  MergedRow,
  'rarity' | 'boss_type' | 'encounter_id' | 'set'
> &
  SlotEntry
function stage(
  boss_type: string,
  rarity: MergedRow['rarity'],
  set: number,
  ...names: string[]
): Encounter[] {
  return names.map((boss_name, encounter_id) => ({
    boss_type,
    boss_name,
    rarity,
    set,
    encounter_id
  }))
}
const slots = [
  ...stage('Magnus', 'Mythic', 2, 'Magnus the Red', 'Abraxas', 'Thaumachus'),
  ...stage('Mortarion', 'Mythic', 1, 'Mortarion', 'Sibyll', 'Typhus'),
  ...stage('Szarekh', 'Legendary', 3, 'Szarekh', 'Anuphet', 'Thutmose'),
  ...stage(
    'Ghazghkull',
    'Legendary',
    4,
    'Ghazghkull Thraka',
    'Gulgortz',
    'Snotflogga'
  ),
  ...stage(
    'Avatar of Khaine',
    'Legendary',
    5,
    'Avatar of Khaine',
    'Eldryon',
    'Jain Zar'
  )
]
const extra = stage('Riptide', 'Legendary', 1, 'Riptide', 'Shadowsun', 'Re’vas')
const all = [...slots, ...extra]
const budgets = [22, 3, 4, 26, 1, null, 14, 3, 1, null, 3, 4, 27, 4, 2]
export const actualTargets = Object.fromEntries(
  slots.map((s, i) => [
    targetRowKey(s),
    {
      season: '111',
      sampleCount: 7 + i,
      tokensToKill: (budgets[i] ?? 18) + [2.4, 0.8, -0.6][i % 3]!
    }
  ])
)
export function exampleOps(failed: boolean): EncounterOpsSlice {
  return {
    seasonNumber: 112,
    loadFailed: failed,
    byKey: Object.fromEntries(
      all.map((s, i) => {
        const key = targetRowKey(s)
        return [
          key,
          {
            key,
            bossType: s.boss_type,
            rarity: s.rarity,
            set: s.set,
            encounterId: asEncounterId(s.encounter_id),
            difficultyCode: levelLabel(s.rarity, s.set),
            heraldBossId: s.boss_type,
            notes: i === 1 ? 'Call before taking the last turn.' : null,
            roleIds: [],
            roleLabels: {},
            behaviour: i === 11 ? 'skip' : 'kill',
            thresholdHpPct: null
          }
        ]
      })
    )
  }
}
function targets() {
  return slots.flatMap((s, i): TargetRow[] => {
    const n = budgets[i]
    if (n == null) return []
    return [
      {
        boss_name: s.boss_type,
        rarity: s.rarity,
        set: s.set,
        encounter_id: s.encounter_id,
        season_number: i === 2 ? '' : '112',
        target_tokens: n,
        source:
          i === 1 || i === 2 || i === 8 || i === 6
            ? 'historical_seed'
            : 'officer_manual',
        seeded_from_seasons:
          i === 1
            ? 'fallback from L3'
            : i === 8
              ? 'None available'
              : i === 2 || i === 6
                ? '110,111'
                : null,
        updated_at: '2026-01-09T00:30:00Z',
        updated_by: null,
        notes:
          i === 0
            ? 'Save a turn for the final loop.'
            : i === 7
              ? 'Wait for the main boss call.'
              : null,
        skip: i === 4 || i === 8
      }
    ]
  })
}
export function targetExamples(id: string) {
  let rows = targets()
  let saved = false
  let retry = id.endsWith('--failed')
  const config = {
    config_id: 'example',
    season_number: 112,
    slots: id.endsWith('--empty') ? [] : slots
  }
  return (url: URL, method: string, init?: RequestInit) => {
    const path = url.pathname
    if (path.endsWith('/schedule')) {
      return Response.json({
        current: config,
        selected: config,
        upcoming: { config_id: 'next', season_number: 113, slots: extra },
        all: { slots: all, config_ids: ['example', 'next'] }
      })
    }
    if (path.endsWith('/target-tokens') && method === 'GET') {
      if (retry || (saved && id.endsWith('--stale'))) {
        retry = false
        saved = false
        return new Response(null, { status: 503 })
      }
      return Response.json({ rows })
    }
    if (id.endsWith('--save-error')) return new Response(null, { status: 503 })
    if (path.endsWith('/herald/boss-config'))
      return Response.json(method === 'GET' ? { config: null } : { ok: true })
    if (path.startsWith('/api/season-config/'))
      return Response.json({ ok: true })
    if (path.endsWith('/target-tokens/seed'))
      return Response.json({
        rows_written: 3,
        rows_preserved: 5,
        seeded_from_seasons: '110,111'
      })
    if (path.endsWith('/target-tokens')) {
      saved = true
      const value =
        method === 'DELETE'
          ? Object.fromEntries(url.searchParams)
          : JSON.parse(String(init?.body))
      const match = (r: TargetRow) =>
        r.boss_name === value.boss_name &&
        r.set === Number(value.set) &&
        r.rarity === value.rarity &&
        r.encounter_id === Number(value.encounter_id)
      const current = rows.find(match)
      if (method === 'PATCH') {
        rows = rows.map((r) => (match(r) ? { ...r, notes: value.notes } : r))
      } else if (method === 'DELETE') {
        rows = rows.filter((r) => !match(r))
      } else if (method === 'PUT') {
        rows = rows.filter((r) => !match(r))
        rows.push({
          ...current,
          ...value,
          source: 'officer_manual',
          seeded_from_seasons: null,
          updated_at: '2026-01-11T15:00:00Z'
        })
      }
      return Response.json({ ok: true })
    }
    return new Response(null, { status: 405 })
  }
}

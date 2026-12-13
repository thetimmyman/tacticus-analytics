import type {
  RecommendedTeam,
  TeamComposition
} from '@tacticus/app-core/meta-analysis.types'
import {
  readMetaAnalysisScopedPayload,
  type MetaAnalysisScope
} from '@/app/lib/meta/meta-analysis-scope'
import type { MetaAnalysisSource } from '../_types'
import { compareStages, type Encounter } from './analysis'
import { MIN_RECOMMENDED_BATTLES } from '../_constants'

type Snapshot<T> = {
  rows: T[]
  scope: MetaAnalysisScope | null
  source: MetaAnalysisSource | null
}
type Directory = { names: Record<string, string>; singlePass: string[] }
export type Report = {
  picks: Snapshot<RecommendedTeam>
  directory: Directory
  directoryFailed: boolean
}
export type Detail = Snapshot<TeamComposition>

async function readRows<T>(
  url: string,
  signal: AbortSignal
): Promise<Snapshot<T>> {
  const response = await fetch(url, { credentials: 'include', signal })
  if (!response.ok) throw new Error('Analysis unavailable')
  const body = await response.json()
  if (!Array.isArray(body) && !Array.isArray(body?.data))
    throw new Error('Missing results')
  const payload = readMetaAnalysisScopedPayload<T>(body)
  const source = response.headers.get('x-meta-source')
  return {
    rows: payload.data,
    scope: payload.scope,
    source:
      source === 'meta-atlas-rpc' ||
      source === 'fallback-disabled' ||
      source === 'fallback-error'
        ? source
        : null
  }
}
async function readDirectory(
  query: URLSearchParams,
  signal: AbortSignal
): Promise<Directory> {
  const response = await fetch('/api/meta-analysis/boss-names?' + query, {
    credentials: 'include',
    signal
  })
  if (!response.ok) throw new Error('Stage list unavailable')
  const names = await response.json()
  if (!names || Array.isArray(names) || typeof names !== 'object')
    throw new Error('Missing stages')
  return {
    names,
    singlePass: (response.headers.get('x-single-pass-stages') ?? '')
      .split(',')
      .map((code) => code.trim())
      .filter(Boolean)
  }
}
function failed<T>(previous?: Snapshot<T>): Snapshot<T> {
  return {
    rows: previous?.rows ?? [],
    scope: previous?.scope ?? null,
    source: 'fallback-error'
  }
}
export async function readSeason(
  season: string,
  rarity: string,
  signal: AbortSignal,
  previous?: Report
): Promise<Report> {
  const query = new URLSearchParams({ season, rarity })
  const [choices, levels] = await Promise.allSettled([
    readRows<RecommendedTeam>(
      '/api/meta-analysis/recommendations?' + query,
      signal
    ),
    readDirectory(query, signal)
  ])
  const picks =
    choices.status === 'fulfilled' && choices.value.source !== 'fallback-error'
      ? choices.value
      : failed(previous?.picks)
  const rows = picks.rows
    .filter(
      (row) => (row?.composition?.battlesCount ?? 0) >= MIN_RECOMMENDED_BATTLES
    )
    .sort(compareStages)
  return {
    picks: { ...picks, rows },
    directory:
      levels.status === 'fulfilled'
        ? levels.value
        : (previous?.directory ?? { names: {}, singlePass: [] }),
    directoryFailed: levels.status === 'rejected'
  }
}

export async function readLineups(
  season: string,
  enemy: Encounter,
  signal: AbortSignal,
  previous?: Detail
): Promise<Detail> {
  const query = new URLSearchParams({
    season,
    rarity: enemy.rarity,
    set: String(enemy.set),
    encounterId: String(enemy.encounterId),
    minBattles: String(MIN_RECOMMENDED_BATTLES),
    limit: '50'
  })
  try {
    const data = await readRows<TeamComposition>(
      '/api/meta-analysis?' + query,
      signal
    )
    return data.source === 'fallback-error' ? failed(previous) : data
  } catch {
    return failed(previous)
  }
}

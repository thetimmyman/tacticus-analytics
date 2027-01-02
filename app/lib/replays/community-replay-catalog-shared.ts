// Client-safe: no `server-only`, db or Node imports (the client catalogue page imports it).
import {
  EXTERNAL_REPLAY_PROVIDERS,
  externalReplayHostLabel,
  type ExternalReplayProvider
} from '@/app/lib/guild-ops/external-replay-identity'

export const CATALOG_PAGE_SIZE = 48

/** Sorts the UI offers. Keys are part of the URL, so treat them as stable. */
export const CATALOG_SORTS = {
  damage: { label: 'Highest damage', column: 'damage', ascending: false },
  recent: { label: 'Newest', column: 'source_published_at', ascending: false },
  featured: { label: 'Featured first', column: 'is_featured', ascending: false }
} as const

export type CatalogSort = keyof typeof CATALOG_SORTS

export const isCatalogSort = (value: unknown): value is CatalogSort =>
  typeof value === 'string' &&
  Object.prototype.hasOwnProperty.call(CATALOG_SORTS, value)

export type CommunityReplay = {
  id: string
  title: string
  bossId: string | null
  bossName: string
  difficulty: string | null
  raritySet: string | null
  mapId: string | null
  damage: number | null
  units: string[]
  season: string | null
  encounterRole: string | null
  isFeatured: boolean
  visibility: string | null
  videoUrl: string | null
  /** Site the replay plays on. */
  host: ExternalReplayProvider | null
  sourceDate: string | null
  /** What sourceDate is: the battle itself, or the upload of a video of it. */
  dateBasis: 'battle' | 'upload' | null
  tags: string[]
  href: string
}

export type CommunityReplayFilters = {
  boss?: string | null
  unit?: string | null
  board?: string | null
  difficulty?: string | null
  season?: string | null
  role?: string | null
  featuredOnly?: boolean
  source?: ExternalReplayProvider | null
  search?: string | null
}

export type CommunityReplayPage = {
  replays: CommunityReplay[]
  total: number
  page: number
  pageSize: number
  loadFailed: boolean
  outOfRange?: boolean
}

export type ReplayOption = { value: string; count: number; label?: string }
export type CommunityReplayFacets = {
  loadFailed?: boolean
  boards?: ReplayOption[]
  units?: ReplayOption[]
  roles?: ReplayOption[]
  sources?: ReplayOption[]
  featured?: number
  bosses: { value: string; label: string; count: number }[]
  difficulties: { value: string; count: number }[]
  seasons: { value: string; count: number }[]
}

export const REPLAY_FILTERS = [
  'q',
  'boss',
  'unit',
  'season',
  'difficulty',
  'board',
  'role',
  'source',
  'featured'
] as const
export type ReplayFilter = (typeof REPLAY_FILTERS)[number]
export type ReplayChange = Partial<
  Record<ReplayFilter | 'sort' | 'page', string | null>
>

export function readReplayQuery(query: URLSearchParams) {
  const text = (name: ReplayFilter) => query.get(name)?.trim() || null
  const filters: CommunityReplayFilters = {
    boss: text('boss'),
    unit: text('unit'),
    role: text('role'),
    season: text('season'),
    board: text('board'),
    difficulty: text('difficulty'),
    featuredOnly: text('featured') === '1',
    source:
      EXTERNAL_REPLAY_PROVIDERS.find((name) => name === text('source')) ?? null,
    search: text('q')?.slice(0, 80) ?? null
  }
  const sort = query.get('sort')?.trim()
  const requested = Number(query.get('page'))
  const page =
    requested > 0 &&
    Number.isSafeInteger(requested) &&
    Number.isSafeInteger(requested * CATALOG_PAGE_SIZE)
      ? requested
      : 1
  return {
    filters,
    page,
    sort: isCatalogSort(sort) ? sort : ('damage' as CatalogSort)
  }
}

export function changeReplayQuery(query: string, changes: ReplayChange) {
  const next = new URLSearchParams(query)
  if (!('page' in changes)) next.delete('page')
  for (const [key, value] of Object.entries(changes)) {
    if (
      !value?.trim() ||
      (key === 'page' && value === '1') ||
      (key === 'sort' && value === 'damage')
    )
      next.delete(key)
    else next.set(key, value.trim())
  }
  return next.toString()
}

export function resetReplayQuery(query: string) {
  const next = new URLSearchParams(query)
  for (const key of REPLAY_FILTERS) next.delete(key)
  next.delete('page')
  return next.toString()
}

export function boardLabel(raw: string) {
  return (
    raw
      .replace(/^GB_/i, '')
      .replace(/_/g, ' ')
      .replace(/([a-z])([A-Z])/g, '$1 $2')
      .trim() || raw
  )
}

export function roleLabel(value: string) {
  if (value === 'boss') return 'Main boss'
  if (value === 'prime') return 'Prime'
  if (value === 'sideboss') return 'Side boss'
  return value
}

const sourceDateFormat = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  timeZone: 'UTC'
})

/** "Raidman · Battle 3 Dec 2026" or "YouTube · Uploaded 3 Dec 2026". */
export function sourceLabel(replay: CommunityReplay) {
  const time = Date.parse(replay.sourceDate ?? '')
  const date = Number.isFinite(time) ? sourceDateFormat.format(time) : null
  const verb = { battle: 'Battle ', upload: 'Uploaded ' }
  return [
    replay.host && externalReplayHostLabel(replay.host),
    date && (replay.dateBasis ? verb[replay.dateBasis] : '') + date
  ]
    .filter(Boolean)
    .join(' · ')
}

export function stageLabel(replay: CommunityReplay) {
  return replay.raritySet || replay.difficulty || null
}

export function replayComparison(
  a: CommunityReplay,
  b: CommunityReplay
): { reason: string } | { difference: number } {
  if (a.damage === null || b.damage === null)
    return { reason: 'Damage unavailable' }
  const context = [
    [a.bossId, b.bossId, 'Different bosses'],
    [a.encounterRole, b.encounterRole, 'Different encounter roles'],
    [stageLabel(a), stageLabel(b), 'Different stages'],
    [a.mapId, b.mapId, 'Different maps'],
    [a.season, b.season, 'Different seasons']
  ] as const
  for (const [left, right, reason] of context) {
    if (!left || !right) return { reason: 'Incomplete encounter details' }
    if (left !== right) return { reason }
  }
  return { difference: a.damage - b.damage }
}

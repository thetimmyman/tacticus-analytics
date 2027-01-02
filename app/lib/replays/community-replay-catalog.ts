import 'server-only'

import { completeRows } from '@/app/lib/analytics/complete-rows'
import {
  externalReplayHostLabel,
  identifyExternalReplay,
  parseExternalReplayKey,
  type ExternalReplayProvider
} from '@/app/lib/guild-ops/external-replay-identity'
import { db } from '@/app/lib/db'
import { getBossDisplayName } from '@/app/lib/resolvers/boss-identity'
import { getPlaybookId } from '@/app/lib/boss-playbooks/playbook-id'
import { TERMINUS_SOURCE_SYSTEM } from '@/app/lib/replays/replay-source'
import {
  CATALOG_PAGE_SIZE,
  CATALOG_SORTS,
  type CatalogSort,
  type CommunityReplay,
  type CommunityReplayFacets,
  type CommunityReplayFilters,
  type CommunityReplayPage
} from '@/app/lib/replays/community-replay-catalog-shared'

export * from '@/app/lib/replays/community-replay-catalog-shared'

// Reads use the authenticated RLS client, never the service role: the visibility policy alone
// decides what a viewer sees, and this module adds no visibility logic that could widen it.

const CATALOG_SELECT = [
  'id',
  'boss_id',
  'title',
  'difficulty',
  'rarity_set',
  'map_id',
  'damage',
  'units',
  'season',
  'is_featured',
  'video_url',
  'source_published_at',
  'source_date_basis',
  'visibility',
  'tags',
  'encounter_role'
].join(',')

const toStringArray = (value: unknown): string[] =>
  Array.isArray(value)
    ? value.filter((entry): entry is string => typeof entry === 'string')
    : []

const mapRow = (row: Record<string, unknown>): CommunityReplay => {
  const bossId = typeof row.boss_id === 'string' ? row.boss_id : null
  const bossName = bossId ? getBossDisplayName(bossId) : 'Unknown boss'
  // The link is rebuilt from the host id; a stored URL is never opened as it is.
  const recording = identifyExternalReplay(
    typeof row.video_url === 'string' ? row.video_url : null
  )
  const playbookId = bossId ? getPlaybookId(bossName) : null
  const season =
    row.season === null || row.season === undefined ? null : String(row.season)
  return {
    id: String(row.id),
    title:
      typeof row.title === 'string' && row.title.trim()
        ? row.title.trim()
        : 'Replay',
    bossId,
    bossName,
    difficulty: typeof row.difficulty === 'string' ? row.difficulty : null,
    raritySet: typeof row.rarity_set === 'string' ? row.rarity_set : null,
    mapId: typeof row.map_id === 'string' ? row.map_id : null,
    damage: typeof row.damage === 'number' ? row.damage : null,
    units: toStringArray(row.units),
    season,
    encounterRole:
      typeof row.encounter_role === 'string' ? row.encounter_role : null,
    isFeatured: Boolean(row.is_featured),
    visibility: typeof row.visibility === 'string' ? row.visibility : null,
    videoUrl: recording?.url ?? null,
    host: recording?.provider ?? null,
    sourceDate:
      typeof row.source_published_at === 'string'
        ? row.source_published_at
        : null,
    dateBasis:
      row.source_date_basis === 'battle' || row.source_date_basis === 'upload'
        ? row.source_date_basis
        : null,
    tags: toStringArray(row.tags),
    href: playbookId
      ? `/boss-playbooks/${encodeURIComponent(playbookId)}?replay=${encodeURIComponent(String(row.id))}`
      : '/replays'
  }
}

// PostgREST 400s on unescaped commas/parens inside `or(...)`.
const sanitizeSearch = (term: string) =>
  term
    .replace(/[,()*\\%_"]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 80)

/* eslint-disable @typescript-eslint/no-explicit-any -- boss_playbook_replays columns run ahead of the generated app DB types */
const applyFilters = (query: any, filters: CommunityReplayFilters) => {
  // Non-negotiable and applied first: this site surfaces the Terminus lane only.
  let next = query.eq('source_system', TERMINUS_SOURCE_SYSTEM)
  if (filters.boss) next = next.eq('boss_id', filters.boss)
  if (filters.unit) {
    const unit = filters.unit
    // PostgREST's array shorthand joins entries with commas. Keep punctuation
    // inside a single quoted element when a unit name needs it.
    const selection = /[{},\\"]/.test(unit)
      ? '{' + JSON.stringify(unit) + '}'
      : [unit]
    next = next.contains('units', selection)
  }
  if (filters.board) next = next.eq('map_id', filters.board)
  if (filters.difficulty) next = next.eq('rarity_set', filters.difficulty)
  if (filters.season) next = next.eq('season', filters.season)
  if (filters.role) next = next.eq('encounter_role', filters.role)
  if (filters.featuredOnly) next = next.eq('is_featured', true)
  if (filters.source) next = next.like('external_key', filters.source + ':%')
  const search = filters.search ? sanitizeSearch(filters.search) : ''
  if (search) {
    const predicates = [
      'title.ilike.%' + search + '%',
      'boss_id.ilike.%' + search + '%'
    ]
    // A spaced boss name can also be a compact identifier in the catalog.
    if (/\s/.test(filters.search ?? ''))
      predicates.push('boss_id.ilike.%' + search.replace(/\s/g, '') + '%')
    next = next.or(predicates.join(','))
  }
  return next
}

export async function loadCommunityReplayPage(
  filters: CommunityReplayFilters,
  { page = 1, sort = 'damage' }: { page?: number; sort?: CatalogSort } = {}
): Promise<CommunityReplayPage> {
  const safePage = Number.isFinite(page) && page > 0 ? Math.floor(page) : 1
  const from = (safePage - 1) * CATALOG_PAGE_SIZE
  const to = from + CATALOG_PAGE_SIZE - 1
  const { column, ascending } = CATALOG_SORTS[sort] ?? CATALOG_SORTS.damage

  try {
    const supabase = await db()
    const query = applyFilters(
      (supabase as any)
        .from('boss_playbook_replays')
        .select(CATALOG_SELECT, { count: 'exact' }),
      filters
    )
      .order(column, { ascending, nullsFirst: false })
      .order('id', { ascending: true })
      .range(from, to)

    const { data, error, count } = await query
    if (
      safePage > 1 &&
      (error?.code === 'PGRST103' ||
        (!error && typeof count === 'number' && from >= count))
    ) {
      return {
        replays: [],
        total: typeof count === 'number' ? count : 0,
        page: safePage,
        pageSize: CATALOG_PAGE_SIZE,
        outOfRange: true,
        loadFailed: false
      }
    }
    if (
      error ||
      !Number.isSafeInteger(count) ||
      count < 0 ||
      !Array.isArray(data) ||
      data.length !== Math.min(CATALOG_PAGE_SIZE, count - from)
    ) {
      throw new Error('Incomplete replay page')
    }
    const replays = (data as Array<Record<string, unknown>>).map(mapRow)
    if (new Set(replays.map((row) => row.id)).size !== replays.length)
      throw new Error('Unstable replay page')
    return {
      replays,
      total: count,
      page: safePage,
      pageSize: CATALOG_PAGE_SIZE,
      loadFailed: false
    }
  } catch {
    console.warn('[replays] Failed to load community replay catalog')
    return {
      replays: [],
      total: 0,
      page: safePage,
      pageSize: CATALOG_PAGE_SIZE,
      loadFailed: true
    }
  }
}

type ChoiceRow = {
  id: string
  boss_id: string | null
  rarity_set: string | null
  season: string | number | null
  map_id: string | null
  external_key: string | null
  encounter_role: string | null
  units: unknown
  is_featured: boolean | null
}

function choices(
  rows: ChoiceRow[],
  values: (row: ChoiceRow) => Array<string | null>
) {
  const counts = new Map<string, number>()
  for (const row of rows) {
    for (const value of new Set(values(row))) {
      if (value) counts.set(value, (counts.get(value) ?? 0) + 1)
    }
  }
  return Array.from(counts, ([value, count]) => ({ value, count })).sort(
    (a, b) => a.value.localeCompare(b.value, 'en-US', { numeric: true })
  )
}

// Count visible attempts, not slots. Every page uses the same source and
// viewer as the replay list. Never label a truncated scan as the whole catalog.
export async function loadCommunityReplayFacets(): Promise<CommunityReplayFacets> {
  try {
    const supabase = await db()
    const rows = await completeRows<ChoiceRow>(
      (from, to) =>
        (supabase as any)
          .from('boss_playbook_replays')
          .select(
            'id,boss_id,rarity_set,season,map_id,encounter_role,external_key,units,is_featured',
            { count: 'exact' }
          )
          .eq('source_system', TERMINUS_SOURCE_SYSTEM)
          .order('id', { ascending: true })
          .range(from, to),
      (row) => row.id
    )
    return {
      bosses: choices(rows, (row) => [row.boss_id])
        .map((option) => ({
          ...option,
          label: getBossDisplayName(option.value)
        }))
        .sort((a, b) => a.label.localeCompare(b.label, 'en-US')),
      seasons: choices(rows, (row) => [
        row.season == null ? null : String(row.season)
      ]).reverse(),
      difficulties: choices(rows, (row) => [row.rarity_set]),
      roles: choices(rows, (row) => [row.encounter_role]),
      sources: choices(rows, (row) => [
        parseExternalReplayKey(row.external_key)?.provider ?? null
      ]).map((option) => ({
        ...option,
        label: externalReplayHostLabel(option.value as ExternalReplayProvider)
      })),
      boards: choices(rows, (row) => [row.map_id]),
      units: choices(rows, (row) => toStringArray(row.units)),
      featured: rows.filter((row) => row.is_featured).length
    }
  } catch {
    console.warn('[replays] Failed to load catalog facets')
    return { bosses: [], seasons: [], difficulties: [], loadFailed: true }
  }
}
/* eslint-enable @typescript-eslint/no-explicit-any */

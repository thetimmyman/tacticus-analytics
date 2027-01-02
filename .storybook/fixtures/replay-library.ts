import { HeroCatalog } from '@/app/lib/catalogs/heroes'
import { exampleTeam } from './officer-review'
import {
  CATALOG_PAGE_SIZE,
  readReplayQuery,
  type CommunityReplay,
  type CommunityReplayPage,
  type CommunityReplayFacets
} from '@/app/lib/replays/community-replay-catalog-shared'

export const replayHeroes = new HeroCatalog(
  exampleTeam.map((row, index) => ({
    displayName: row.display_name,
    unitId: 'unit-' + index,
    engineId: 'unit-' + index,
    faction: 'Example',
    traits: [],
    category: 'hero' as const,
    iconUrl: row.web_icon_url
  }))
)

const unitNames = exampleTeam.map((row) => row.display_name)
const targets = [
  ['Magnus', 'Magnus the Red', 'magnus'],
  ['AvatarOfKhaine', 'Avatar of Khaine', 'avatar-of-khaine'],
  ['Mortarion', 'Mortarion', 'mortarion']
] as const
const catalog: CommunityReplay[] = Array.from({ length: 107 }, (_, index) => {
  const target = targets[index < 2 ? 0 : index % 3]!
  const missing = index === 4
  const map = index < 2 ? 1 : 1 + (index % 2)
  const title = [
    'Opening around the left flank',
    'Holding the center until the final round',
    'Moving the team through the eastern gap',
    'A longer route around the wall to keep the team together for round four'
  ][index % 4]
  return {
    id: 'example-' + index,
    title: title + ' · Run ' + (index + 1),
    bossId: target[0],
    bossName: target[1],
    mapId: 'GB_' + target[0] + '_0' + map,
    season: index < 2 ? '112' : String(112 - (index % 4)),
    raritySet: index < 2 ? 'L2' : index % 2 ? 'M1' : 'L2',
    difficulty: null,
    encounterRole: index === 6 ? 'prime' : 'boss',
    isFeatured: index % 13 === 0,
    visibility: index === 6 ? 'guild' : 'public',
    damage: index === 106 ? null : 1476200 - index * 11023,
    videoUrl: missing
      ? null
      : index % 3 === 1
        ? 'https://tacticus-raidman.com/public/replays/' +
          index.toString(16).padStart(64, '0')
        : 'https://www.youtube.com/watch?v=' + String(index).padStart(11, '0'),
    host: missing ? null : index % 3 === 1 ? 'raidman' : 'youtube',
    sourceDate: missing ? null : '2026-12-0' + (1 + (index % 9)) + 'T12:00:00Z',
    dateBasis: missing ? null : index % 3 === 1 ? 'battle' : 'upload',
    href: missing
      ? '/replays'
      : '/boss-playbooks/' + target[2] + '?replay=example-' + index,
    units: missing
      ? []
      : index === 1
        ? unitNames.slice(1)
        : index % 4 === 0
          ? unitNames
          : unitNames.slice(0, 5),
    tags: []
  }
})

function options(read: (entry: CommunityReplay) => string[]) {
  const values = new Map<string, number>()
  for (const entry of catalog)
    for (const value of read(entry))
      values.set(value, (values.get(value) ?? 0) + 1)
  return Array.from(values, ([value, count]) => ({ value, count }))
}
const facets: CommunityReplayFacets = {
  bosses: targets.map(([value, label]) => ({
    value,
    label,
    count: catalog.filter((c) => c.bossId === value).length
  })),
  units: options((c) => c.units),
  boards: options((c) => (c.mapId ? [c.mapId] : [])),
  roles: options((c) => (c.encounterRole ? [c.encounterRole] : [])),
  difficulties: options((c) => (c.raritySet ? [c.raritySet] : [])),
  seasons: options((c) => (c.season ? [c.season] : [])),
  sources: options((c) => (c.host ? [c.host] : [])),
  featured: catalog.filter((c) => c.isFeatured).length
}

export function replayPage(query: string, scene: string) {
  const { filters: f, sort, page } = readReplayQuery(new URLSearchParams(query))
  const entries = catalog.filter(
    (row) =>
      (!f.search ||
        (row.title + ' ' + row.bossName)
          .toLowerCase()
          .includes(f.search.toLowerCase())) &&
      (!f.board || f.board === row.mapId) &&
      (!f.boss || f.boss === row.bossId) &&
      (!f.difficulty || f.difficulty === row.raritySet) &&
      (!f.season || f.season === row.season) &&
      (!f.unit || row.units.includes(f.unit)) &&
      (!f.role || f.role === row.encounterRole) &&
      (!f.featuredOnly || row.isFeatured) &&
      (!f.source || f.source === row.host)
  )
  if (sort === 'recent') entries.reverse()
  if (sort === 'featured')
    entries.sort((a, b) => Number(b.isFeatured) - Number(a.isFeatured))
  const pageSize = CATALOG_PAGE_SIZE
  const result: CommunityReplayPage = {
    replays: entries.slice((page - 1) * pageSize, page * pageSize),
    total: entries.length,
    page,
    pageSize,
    loadFailed: scene === 'retry',
    outOfRange: page > 1 && entries.length <= (page - 1) * pageSize
  }
  const choices: CommunityReplayFacets =
    scene === 'options'
      ? { bosses: [], seasons: [], difficulties: [], loadFailed: true }
      : facets
  return {
    query,
    filters: f,
    sort,
    result,
    facets: choices,
    canOpenGuide: scene !== 'member'
  }
}

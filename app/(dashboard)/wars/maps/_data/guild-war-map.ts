import rawIndex from '@/public/images/game-assets/guild-war/index.json'

// Accessors over the extractor output (art and layout only). The 5x3 grid changes across
// seasons A-D, so derive from GlobalConfig; never hardcode.

const ASSET_BASE = '/images/game-assets/guild-war'

export interface GuildWarZoneType {
  visualId: string | null
  buffId: string | null
  canBeMoved: boolean | null
  score: number | null
}

export interface GuildWarMapPoolEntry {
  boardId: string
  spawnPointsSet: number | null
}

export interface GuildWarSeason {
  zoneGrid: string[][]
  nextSeasonConfigId: string | null
  mapPool: GuildWarMapPoolEntry[]
  zoneTypes: Record<string, GuildWarZoneType>
}

interface GuildWarMapIndex {
  schemaVersion: number
  sourceBuildId: string
  provenanceClass: string
  note: string
  seasons: Record<string, GuildWarSeason>
  zoneIcons: Record<string, string>
  boardThumbnails: Record<string, string>
  boardsMissingArt: string[]
}

const index = rawIndex as unknown as GuildWarMapIndex

export const guildWarSourceBuildId = index.sourceBuildId

export const guildWarSeasonIds = Object.keys(index.seasons).sort()

export function getGuildWarSeason(seasonId: string): GuildWarSeason | null {
  return index.seasons[seasonId] ?? null
}

export function zoneIconUrl(
  visualId: string | null | undefined
): string | null {
  if (!visualId) return null
  // Config is camelCase; bundles are lowercase.
  // The game config spells the Armoury visual differently from the asset.
  const key = visualId.toLowerCase()
  const rel = index.zoneIcons[key === 'armory' ? 'armoury' : key]
  return rel ? `${ASSET_BASE}/${rel}` : null
}

export function boardThumbnailUrl(boardId: string): string | null {
  const rel = index.boardThumbnails[boardId]
  return rel ? `${ASSET_BASE}/${rel}` : null
}

/** Several rotations share a grid. Never break a tie with a made-up season. */
export function matchSeasonIds(observedZoneTypes: readonly string[]) {
  const layouts = guildWarSeasonIds.map((id) => ({
    id,
    zones: new Set(index.seasons[id]?.zoneGrid.flat() ?? [])
  }))
  const observed = [
    ...new Set(observedZoneTypes.map((zone) => zone.trim()))
  ].filter((zone) => layouts.some((layout) => layout.zones.has(zone)))
  if (!observed.length) return []
  return layouts
    .filter((layout) => observed.every((zone) => layout.zones.has(zone)))
    .map((layout) => layout.id)
}

const effects: Record<string, string> = {
  EnvFlakFire_Regional: 'Flak fire · Regional',
  EnvDefenderHealthBuff2_Global: 'Defender health · Global',
  EnvArmourSupplies_Regional: 'Armour supplies · Regional',
  EnvArtillerySupport_Regional: 'Artillery support · Regional',
  EnvAngelsOfDeath_Regional: 'Angels of Death · Regional',
  EnvFortified_Local: 'Fortified · Local',
  EnvValkyrieStrike_Global: 'Valkyrie strike · Global'
}
export function zoneEffect(buffId?: string | null) {
  if (!buffId) return 'None'
  return effects[buffId] ?? 'Unknown effect'
}
export function boardsForSpawn(pool: GuildWarMapPoolEntry[], spawn: string) {
  return spawn === 'all'
    ? pool
    : pool.filter(
        (entry) =>
          entry.spawnPointsSet != null && String(entry.spawnPointsSet) === spawn
      )
}
export function seasonLabel(seasonId: string): string {
  const suffix = seasonId.replace(/^guildWarSeason/, '')
  return suffix ? `Season ${suffix}` : seasonId
}

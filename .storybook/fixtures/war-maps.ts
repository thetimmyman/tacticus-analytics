import { getGuildWarSeason } from '@/app/(dashboard)/wars/maps/_data/guild-war-map'
import { zoneDisplayName } from '@/app/lib/war/war-naming'
export function mapScene() {
  const id = new URLSearchParams(window.location.search).get('id') ?? ''
  return id.startsWith('ui-war-maps--') ? id.slice('ui-war-maps--'.length) : ''
}
const roster = Array.from({ length: 29 }, (_, i) => ({
  display_name: 'Example ' + String(i + 1).padStart(2, '0'),
  player_level: 72 - i,
  role: i === 0 ? 'officer' : 'member'
}))
const battle = {
  war_id: 'example-war-latest',
  war_status: 'active',
  opponent_guild_name: 'Cinder Wolves',
  battlefield_level: 3
}
type Stored = { zone_id: string; assigned_players: string[] }
let retried = false,
  planReads = 0,
  failedSave = false,
  failedLayout = false
let stored: Stored[] = []
export function resetMapExample() {
  retried = false
  planReads = 0
  failedSave = false
  failedLayout = false
  stored = [
    { zone_id: 'Trenches1', assigned_players: ['Example 01', 'Example 02'] },
    { zone_id: 'HQ', assigned_players: ['Example 05'] }
  ]
  if (mapScene() === 'partial') {
    stored.push(
      {
        zone_id: 'Trenches2',
        assigned_players: ['Former member', 'Example 04']
      },
      { zone_id: 'LandingPad1', assigned_players: ['Example 15'] }
    )
  }
}
export function mapsTable(scene: string, table: string) {
  if (
    ![
      'guild_war_matches',
      'guild_war_settings',
      'guild_war_zones',
      'guild_war_zone_assignments',
      'guild_war_participation',
      'player_mapping',
      'player_avatar_frames'
    ].includes(table)
  )
    return
  const idle = scene === 'empty' || scene === 'recent'
  const season = getGuildWarSeason(
    scene === 'recent' ? 'guildWarSeasonA' : 'guildWarSeasonC'
  )
  const live = (season?.zoneGrid.flat() ?? []).map((zone_type, i) => ({
    id: 'zone-' + i,
    war_id: battle.war_id,
    zone_type,
    zone_number: i === 1 ? 3 : i === 2 ? 2 : i + 1,
    assigned_players:
      i === 2 ? [] : ['Example ' + String(i + 1).padStart(2, '0')],
    zone_status: 'active',
    updated_at: '2026-09-12T12:00:00Z'
  }))
  const zones =
    scene === 'empty' ? [] : scene === 'ambiguous' ? live.slice(0, 3) : live
  let status: string | undefined
  function rows() {
    switch (table) {
      case 'guild_war_settings':
        return scene === 'member' ? [] : [{ preferred_battlefield_level: 4 }]
      case 'guild_war_matches':
        return scene === 'empty' || (idle && status === 'active')
          ? []
          : [{ ...battle, war_status: idle ? 'completed' : 'active' }]
      case 'guild_war_zones':
        return zones
      case 'player_mapping':
        return scene === 'partial'
          ? [
              ...roster,
              roster[3],
              { display_name: 'Example ' + 'W'.repeat(45), player_level: 19 }
            ]
          : roster
      case 'guild_war_participation':
        return roster.map((m, i) => ({ ...m, opted_in: i < 18 }))
      case 'guild_war_zone_assignments':
        return stored
      default:
        return []
    }
  }
  const first = () => Promise.resolve({ data: rows()[0] ?? null, error: null })
  const chain = {
    select: () => chain,
    upsert: (values: Stored[]) => ({
      select: async () => {
        if (table !== 'guild_war_zone_assignments' || scene === 'member')
          throw new Error('Example is read-only')
        if (scene === 'save-error' && !failedSave) {
          failedSave = true
          return { data: null, error: new Error('Example interrupted') }
        }
        stored = [
          ...stored.filter(
            (row) => !values.some((v) => v.zone_id === row.zone_id)
          ),
          ...values
        ]
        return { data: values, error: null }
      }
    }),
    eq: (column: string, value: string) => {
      if (column === 'war_status') status = value
      return chain
    },
    limit: () => chain,
    order: () => chain,
    or: () => chain,
    abortSignal: () => chain,
    maybeSingle: first,
    single: first,
    then: (resolve: (value: unknown) => void) => {
      if (table === 'guild_war_zone_assignments') {
        planReads++
        if (scene === 'plan-pending') return
        if (scene === 'plan-error' && planReads === 1)
          return resolve({
            data: null,
            error: new Error('Example interrupted')
          })
        if (scene === 'concurrent' && planReads === 2)
          stored.push({
            zone_id: 'Trenches3',
            assigned_players: ['Example 18']
          })
      }
      if (table === 'guild_war_zones') {
        if (scene === 'pending') return
        if (scene === 'retry' && !retried) {
          retried = true
          return resolve({
            data: null,
            error: new Error('Example unavailable')
          })
        }
      }
      const data = rows()
      return resolve({ data, error: null, count: data.length })
    }
  }
  return chain
}
export function mapRead(url: URL) {
  if (url.pathname !== '/api/war/zone-config') return Response.json({})
  if (mapScene() === 'layout-error' && !failedLayout) {
    failedLayout = true
    return Response.json({}, { status: 503 })
  }
  const id = url.searchParams.get('season') || 'guildWarSeasonA'
  const season = getGuildWarSeason(id)
  const rarity = ['common', 'uncommon', 'rare', 'epic', 'legendary']
  const bf = Number(url.searchParams.get('bf') ?? '3')
  return Response.json({
    seasonId: id,
    zones: season?.zoneGrid.flatMap((row, r) =>
      row.map((zoneId, column) => ({
        zoneId,
        zoneName: zoneDisplayName(zoneId),
        row: r,
        column,
        ...season.zoneTypes[zoneId],
        recommendedPower: 15000 + 3000 * r,
        baseRarity: rarity[Math.min(bf - 1, r)],
        rarityByBattlefield: Object.fromEntries(
          rarity.map((_, i) => [i + 1, rarity[Math.min(i, r)]])
        )
      }))
    )
  })
}

import type { WarRow } from '@/app/(dashboard)/wars/_components/war-analytics-types'

export const metricsScene = () => {
  const id = new URLSearchParams(window.location.search).get('id') ?? ''
  return id.startsWith('ui-war-metrics--')
    ? id.slice('ui-war-metrics--'.length)
    : ''
}
const opponents = [
  'Cinder Wolves',
  'Sable Watch',
  'Ember Guard',
  'Dusk Legion',
  'Winter Forge',
  'Silver March'
]
const stamps = (i: number, offset = 0) =>
  new Date(Date.UTC(2026, 10, 25 - i * 4, 16, offset)).toISOString()
function history(scene: string): WarRow[] {
  if (scene === 'empty') return []
  const legacy = scene === 'legacy'
  return Array.from({ length: scene === 'long-history' ? 60 : 12 }, (_, i) => {
    const j = i % 6
    const season = 17 - Math.floor(i / 6)
    return {
      war_id: 'example-war-' + i,
      opponent_guild_name:
        scene === 'long-name' && i === 0
          ? 'Cinder Wolves ' + 'W'.repeat(42)
          : (season === 17 ? '' : 'Past ') + opponents[j],
      battlefield_level: 4,
      war_season: season,
      war_start_date: stamps(i, -60 * 60),
      war_end_date: stamps(i),
      war_result: legacy
        ? null
        : season === 17
          ? (['win', 'loss', 'draw', null, 'win', 'win'][j] ?? null)
          : 'loss',
      guild_score: legacy
        ? null
        : season === 17
          ? ([48210, 35770, 40320, null, 34125, 32640][j] ?? null)
          : 30000,
      opponent_score: legacy
        ? null
        : season === 17
          ? ([42530, 45003, 40320, 48900, 31200, 30200][j] ?? null)
          : 34000
    }
  })
}
const member = (i: number) => ({
  player_id: 'example-player-' + i,
  display_name: 'Example ' + String(i + 1).padStart(2, '0')
})
const roster = Array.from({ length: 28 }, (_, i) => member(i))
export const sampleZones = [
  'Trenches1',
  'Trenches2',
  'ComsStation',
  'HQ',
  'unknown'
]
function sampleAttacks(war: WarRow) {
  const n = Number(war.war_id.split('-').at(-1))
  const zoneId = (i: number) => war.war_id + '-zone-' + (i % 4)
  const playerRows = Array.from({ length: 26 }, (_, i) => {
    const player = member(i)
    const who = i === 1 ? 0 : i
    const hits = who < 2 ? 10 : who < 4 ? 7 : 3 + (who % 3)
    if (i > 21 && n % 6 !== 5) return []
    return Array.from({ length: hits }, (_, j) => {
      const lost = (j + who) % 5 === 4
      return {
        id: war.war_id + '-home-' + i + '-' + j,
        war_id: war.war_id,
        zone_id: zoneId(i + j),
        is_guild_member: true,
        attempt_result: lost ? 'loss' : 'win',
        score_earned: lost ? 50 : 550 - who * 7,
        player_id: player.player_id,
        player_name: player.display_name,
        attempt_end_time: stamps(n, -180 + i * 3 + j),
        attempt_status: 'completed',
        attacker_units_lost: j % 4,
        defender_units_json: [
          { remainingHPBefore: 1200, remainingHPAfter: lost ? 300 : null }
        ],
        damage_dealt: null,
        buffs: []
      }
    })
  }).flat()
  return [
    ...playerRows,
    ...Array.from({ length: 12 }, (_, i) => ({
      id: war.war_id + '-away-' + i,
      war_id: war.war_id,
      zone_id: zoneId(i),
      is_guild_member: i === 0 ? null : false,
      player_id: 'rival-' + i,
      player_name: 'Rival ' + i,
      attempt_result: i % 3 === 1 ? 'loss' : 'win',
      score_earned: 335,
      attempt_end_time: stamps(n, -180 + i),
      attempt_status: 'completed',
      attacker_units_lost: 1
    }))
  ]
}
let retry = false
export function metricsTable(scene: string, table: string) {
  const wars = history(scene)
  const rows = () => {
    const matches = wars.filter((w) => !ids || ids.includes(w.war_id))
    switch (table) {
      case 'guild_war_matches':
        return wars
      case 'guild_war_battles':
        return scene === 'legacy' ? [] : matches.flatMap(sampleAttacks)
      case 'player_mapping':
        return roster
      default:
        return []
    }
  }
  if (
    ![
      'guild_war_matches',
      'guild_war_battles',
      'player_mapping',
      'guild_config'
    ].includes(table)
  )
    return
  let ids: string[] | undefined
  let from = 0,
    to = 999
  const chain = {
    select: () => chain,
    eq: () => chain,
    order: () => chain,
    abortSignal: () => chain,
    in: (column: string, list: string[]) => {
      if (column === 'war_id') ids = list
      return chain
    },
    range: (start: number, end: number) => {
      from = start
      to = Math.min(end, start + 248)
      return chain
    },
    maybeSingle: () => Promise.resolve({ data: null, error: null }),
    single: () => Promise.resolve({ data: null, error: null }),
    then: (resolve: (value: unknown) => void) => {
      if (scene === 'loading' && table === 'guild_war_matches') return
      if (
        table === 'guild_war_matches' &&
        (scene === 'error' || (scene === 'retry' && !retry))
      ) {
        retry = true
        return resolve({
          data: null,
          count: null,
          error: new Error('Sample interrupted')
        })
      }
      const result = rows()
      return resolve({
        data: result.slice(from, to + 1),
        count: result.length,
        error: null
      })
    }
  }
  return chain
}

export function metricsReads(scene: string) {
  retry = false
  let rankingFailed = false,
    zonesFailed = false
  return (url: URL, method: string, body: unknown) => {
    if (url.pathname === '/api/wars/analytics/maps' && method === 'GET') {
      if (scene === 'zones-error' && !zonesFailed) {
        zonesFailed = true
        return new Response(null, { status: 503 })
      }
      if (scene === 'empty') return Response.json({ maps: [] })
      return Response.json({
        maps: sampleZones.map((zone_type, i) => ({
          zone_type,
          offense_attacks: i === 4 ? 0 : 40,
          offense_wins: i === 4 ? 0 : 30 - i,
          offense_win_rate: i === 4 ? 0 : 75 - i * 2.5,
          offense_avg_score: 400 - i * 7,
          defense_attacks: 20,
          defense_holds: 8 - i,
          defense_hold_rate: 40 - i * 5,
          defense_avg_conceded: 312
        }))
      })
    }
    if (
      url.pathname === '/api/wars/analytics/player-ranking' &&
      method === 'POST'
    ) {
      if (scene === 'ranking-error' && !rankingFailed) {
        rankingFailed = true
        return new Response(null, { status: 503 })
      }
      const request = body as { warCount?: number; warSeason?: number }
      const matches = history(scene)
        .filter(
          (w) => request.warSeason == null || w.war_season === request.warSeason
        )
        .slice(0, Math.min(request.warCount ?? 6, 50))
      const legacy = scene === 'legacy'
      const excluded = matches.length > 1 ? matches.at(-1) : undefined
      const ranked = legacy
        ? []
        : roster.slice(0, 24).map((player, i) => ({
            playerId: player.player_id,
            playerName:
              (request.warSeason === 16 ? 'Past ' : '') + player.display_name,
            battles: 12,
            scored: 11,
            oneshots: 6,
            cleanups: 2,
            losses: 3,
            npcHits: 1,
            excluded: 1,
            totalMultiplier: i === 1 ? 10 : 10 - i / 4,
            avgMultiplier: (i === 1 ? 10 : 10 - i / 4) / 11,
            normalizedPoints: 5610 - i * 40
          }))
      return Response.json({
        players: ranked,
        formulaVersion: 'war-ranking-v1',
        wars: matches.filter((w) => w !== excluded),
        excludedWars: excluded
          ? [{ warId: excluded.war_id, reason: 'Missing zone events' }]
          : [],
        excludedBattles: {
          'no-result': ranked.length,
          'no-before-hp': 0,
          'no-defenders-alive': 0
        },
        scoredBattles: ranked.length * 11,
        zoneEventPopulation: 187
      })
    }
    return new Response(null, { status: 404 })
  }
}

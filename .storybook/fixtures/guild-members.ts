import type { ExtendedMember } from '@/app/(dashboard)/guild-management/members/components/types'
import { reportNames } from './player-reports'
import { exampleTeam } from './officer-review'

export const memberScene = () => {
  const id = new URLSearchParams(window.location.search).get('id') ?? ''
  return id.startsWith('ui-guild-members--') ? id : ''
}
export const frames = exampleTeam.map(({ web_icon_url }, i) => ({
  avatar_id: 'example-' + i,
  icon_url: web_icon_url
}))

const squads = ['Psykers', 'Summoners', 'Machines', 'Multi-hit'].map(
  (name, i) => ({
    id: 'example-squad-' + i,
    display_name: name,
    team_name: name,
    description: 'A sample role',
    is_meta: true
  })
)
const bosses = [
  'Magnus',
  'Mortarion',
  'Ghazghkull',
  'Avatar of Khaine',
  'Szarekh',
  'HiveTyrant'
]
export function exampleMembers(): ExtendedMember[] {
  return reportNames.map(
    (display_name, i) =>
      ({
        player_id: 'example-pilot-' + i,
        user_id: i % 4 === 1 ? null : 'example-roster-' + i,
        role: i === 2 ? 'leader' : i === 3 || i === 10 ? 'officer' : 'member',
        display_name,
        guild_code: 'EXAMPLE',
        discord_username: i % 3 === 0 ? 'sample-pilot-' + i : null,
        avatar_unit_id: frames[i % frames.length]!.avatar_id,
        hasApiKey: i % 4 !== 1,
        api_key_is_valid: i % 4 === 1 ? null : i !== 7,
        player_level: 49 + i,
        primary_team: i % 3 === 1 ? null : squads[i % 4]?.team_name,
        secondary_team: i % 4 === 2 ? squads[(i + 1) % 4]?.team_name : null,
        tertiary_team: null,
        primary_boss: i % 3 === 1 ? null : bosses[i % bosses.length],
        secondary_boss: i % 3 === 2 ? bosses[(i + 1) % bosses.length] : null,
        boss_preferences:
          i % 3 === 1
            ? null
            : { main_Magnus: 'preferred', main_Mortarion: 'avoid' },
        officer_notes:
          i === 0
            ? 'Available for late rotations.'
            : i === 9
              ? 'Check the next rotation before assigning the final hit. Keep this member with the second group.'
              : null,
        player_notes: i === 0 ? 'I prefer the first group.' : null,
        last_battle_time:
          i === 1
            ? null
            : new Date(Date.now() - 60000 * (20 + i * 476)).toISOString(),
        last_login_at: null,
        last_bomb_time: null
      }) as ExtendedMember
  )
}

const success = (data: unknown) => Promise.resolve({ data, error: null })
export function memberTable(table: string) {
  if (table === 'boss_mapping')
    return {
      select: () => ({
        order: () => success(bosses.map((boss_type) => ({ boss_type })))
      })
    }
  if (table === 'meta_teams')
    return {
      select: () => ({
        order: () => ({ order: () => ({ eq: () => success(squads) }) })
      })
    }
  return null
}
export function memberRpc(
  id: string,
  name: string,
  args: Record<string, unknown>
) {
  if (name === 'get_guild_rarities' && id.endsWith('--rarity-error'))
    return Promise.resolve({
      data: null,
      error: new Error('Example rarities unavailable')
    })
  if (name === 'get_guild_rarities')
    return success(
      ['Mythic', 'Legendary', 'Epic', 'Rare'].map((rarity) => ({ rarity }))
    )
  if (name === 'get_hourly_activity') {
    if (id.endsWith('--activity-error'))
      return Promise.resolve({
        data: null,
        error: new Error('Example report unavailable')
      })
    if (id.endsWith('--inactive')) return success([])
    const values = [
      13, 11, 9, 6, 2, 4, 2, 3, 3, 5, 11, 18, 13, 16, 24, 11, 8, 14, 23, 29, 16,
      25, 35, 21
    ].map((n) =>
      args.p_roles || args.p_player_names
        ? Math.floor(n / 4)
        : (args.p_rarities as string[] | undefined)?.length === 1
          ? Math.ceil(n / 2)
          : n
    )
    const total = values.reduce((a, b) => a + b, 0)
    return success(
      values.map((battle_count, hour_of_day) => ({
        hour_of_day,
        battle_count,
        percentage: (100 * battle_count) / total
      }))
    )
  }
  return null
}

export function memberRead(url: URL) {
  const path = url.pathname
  const id = memberScene()
  const rows = exampleMembers()
  if (id.endsWith('--unavailable') && path !== '/api/members/roster')
    return new Response(null, { status: 503 })
  if (path === '/api/player-meta-roles')
    return Response.json({
      rows: [
        {
          id: 'sample-role',
          user_id: rows[0]!.user_id,
          meta_team_id: squads[1]!.id,
          source: 'manual'
        }
      ]
    })
  if (path === '/api/members/token-usage')
    return Response.json(
      id.endsWith('--inactive')
        ? []
        : rows.flatMap(({ display_name, player_id, user_id }, i) =>
            i === 7 || i % 4 === 1
              ? []
              : [
                  {
                    display_name,
                    player_id,
                    user_id,
                    tokens_used: 23 - i,
                    max_possible: 24,
                    tokens_available: i === 11 ? null : 3 - (i % 4),
                    token_next_in_seconds: i % 4 === 0 ? null : 4200 + i * 2841,
                    bombs_available: i % 3 === 0 ? 1 : 0,
                    bombs_available_live: i % 3 === 0 ? 1 : 0,
                    bomb_next_in_seconds: null,
                    bombs_used: 2
                  }
                ]
          )
    )
  if (path === '/api/members/boss-performance')
    return Response.json(
      id.endsWith('--inactive')
        ? {}
        : Object.fromEntries(
            rows.map(({ display_name }, i) => [
              display_name,
              i % 4 === 1
                ? []
                : bosses.slice(0, 4).map((boss_name, j) => ({
                    boss_name,
                    display_key: 'L' + (j + 1) + ' ' + boss_name,
                    encounter_id: 0,
                    set_num: j,
                    tier: 1,
                    rarity: 'Legendary',
                    player_vs_guild_avg: (2 - i + 2 * j) * 2.6,
                    player_vs_cluster_avg: (4 - i + 3 * j) * 2.9,
                    preference: 'neutral'
                  }))
            ])
          )
    )
  if (path === '/api/members/roster')
    return Response.json({
      units: exampleTeam.map((unit, i) => ({
        id: unit.web_icon_url.split('/').at(-1)!.replace('.webp', ''),
        name: unit.display_name,
        faction: 'Example',
        grandAlliance: 'Example',
        rank: 12 + i,
        xpLevel: 40 + i
      })),
      powerLevel: 1240000
    })
  return new Response(null, { status: 404 })
}

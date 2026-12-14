import { RAID_TEAMS } from '@/app/lib/constants/guild-raid-teams'
import type { HeroMappingInfo } from '@/app/(dashboard)/guild-teams/guild-teams-shared'
import type { GuildTeamRosterEntry } from '@/app/(dashboard)/guild-teams/types'
import { getStarsFromProgressionIndex } from '@/app/lib/tacticus/stars'
import { reportNames } from './player-reports'

export const guildTeamsScene = () => {
  const id = new URLSearchParams(window.location.search).get('id') ?? ''
  return id.startsWith('ui-guild-meta-tracker--') ? id : ''
}

const machines = [
  'tyranBiovore',
  'deathCrawler',
  'ultraDreadnought',
  'blackForgefiend'
]
export const teamCatalog: Record<string, HeroMappingInfo> = Object.fromEntries(
  RAID_TEAMS.flatMap((team) => team.heroes).map(
    ({ unitId, displayName }, index) => [
      unitId,
      {
        id: index + 1,
        unit_id: unitId,
        category: machines.includes(unitId) ? 'mow' : 'hero',
        web_icon_url: null,
        display_name: displayName
      }
    ]
  )
)

const guildNames = [
  ...reportNames,
  'Example Riverbank',
  'Example Raven',
  'Example Cobalt',
  'Example Brook',
  'Example Ember',
  'Example Vale',
  'Example Peak West',
  'Example Amber',
  'Example Quartz',
  'Example Hollow'
]

export function rosterResult(scene: string, args: Record<string, unknown>) {
  if (scene.endsWith('--interrupted'))
    return Promise.resolve({
      data: null,
      error: { message: 'Example read failed' }
    })
  const ids = Array.isArray(args.p_unit_ids) ? args.p_unit_ids.map(String) : []
  const names = scene.endsWith('--empty')
    ? []
    : scene.endsWith('--local')
      ? guildNames.slice(0, 1)
      : guildNames
  const data = names.flatMap((name, index) =>
    ids.map((unitId) => {
      const unit = teamCatalog[unitId]
      const sample = (index * 13 + (unit?.id ?? 1) * 5) % 17
      const known = index === 0 || (index !== 3 && sample > 2)
      const progression = known ? 7 + (sample % 12) : null
      const rank =
        unit?.category === 'mow'
          ? null
          : ([
              'Iron I',
              'Bronze I',
              'Silver III',
              'Gold II',
              'Diamond I',
              'Diamond III'
            ][sample % 6] ?? null)
      return {
        player_display_name: name,
        guild_role: index === 0 ? 'Leader' : index < 5 ? 'officer' : 'member',
        unit_id: unitId,
        hero_display_name: unit?.display_name ?? null,
        category: unit?.category ?? null,
        web_icon_url: null,
        stars:
          progression != null
            ? getStarsFromProgressionIndex(progression)
            : null,
        progression_index: progression,
        rarity: !known
          ? null
          : sample < 4
            ? 'Rare'
            : sample < 9
              ? 'Epic'
              : 'Legendary',
        rank_name: known ? rank : null,
        xp_level: known ? 35 + sample : null,
        active_ability_level: known ? 25 + sample : null,
        passive_ability_level: known ? 28 + sample : null,
        synced_at: known ? new Date(Date.now() - 5400000).toISOString() : null
      } satisfies GuildTeamRosterEntry
    })
  )
  return Promise.resolve({ data, error: null })
}

export function trackerRead(path: string) {
  if (path.endsWith('/freshness'))
    return Response.json({
      available: true,
      total: guildNames.length,
      fresh: guildNames.length - 2,
      oldestVerifiedAt: new Date(Date.now() - 28000000).toISOString()
    })
  if (path.endsWith('/tokens'))
    return Response.json(
      guildNames.map((display_name, i) => ({
        display_name,
        tokens_available: i === 3 ? null : i % 4,
        token_next_in_seconds: i === 3 ? null : 1800,
        bombs_available_live: i === 3 ? null : i % 2,
        bombs_used: i % 3,
        bomb_next_in_seconds: i === 3 ? null : 7100
      }))
    )
  if (path.endsWith('/saved'))
    return Response.json({
      teams: [
        {
          id: 'example-team',
          name: 'Example rotation',
          heroes: [
            { unitId: 'admecRuststalker', tier: 'core' },
            { unitId: 'tauCrisis', tier: 'secondary' }
          ],
          updatedAt: '2026-11-05T12:00:00.000Z'
        }
      ]
    })
  return new Response(null, { status: 503 })
}

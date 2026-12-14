import {
  analyzeRoster,
  normalizeUnitName,
  type MetaAtlasTeam
} from '@/app/lib/roster-development/analysis'
import { exampleTeam } from './officer-review'

const icons = Object.fromEntries([
  ...exampleTeam.map((unit) => [
    unit.display_name.toLowerCase(),
    unit.web_icon_url
  ]),
  ...Object.entries({
    Forgefiend: 'blackForgefiend',
    Biovore: 'tyranBiovore',
    Yarrick: 'astraYarrick',
    Typhus: 'deathTyphus',
    Ahriman: 'thousAhriman',
    Neurothrope: 'tyranNeurothrope',
    Haarken: 'blackHaarken',
    Rotbone: 'deathRotbone',
    Shadowsun: 'tauShadowsun',
    'Tyrant Guard': 'tyranTyrantGuard',
    Abaddon: 'blackAbaddon',
    Creed: 'astraCreed',
    'Winged Prime': 'tyranWingedPrime'
  }).map(([name, id]) => [
    name.toLowerCase(),
    '/images/portraits/' + id + '.webp'
  ])
])
const teams = [
  'Bellator, Calgar, Ragnar, Eldryon, Aethana + Biovore',
  'Haarken, Shadowsun, Revas, Aethana, Yarrick + Biovore',
  'Ragnar, Bellator, Aethana, Eldryon, Haarken + Forgefiend',
  'Neurothrope, Rotbone, Typhus, Revas, Ahriman + Biovore',
  'Creed, Calgar, Bellator, Revas, Rotbone + Forgefiend',
  'Calgar, Ragnar, Abaddon, Eldryon, Aethana + Biovore',
  'Tyrant Guard, Winged Prime, Shadowsun, Typhus, Abaddon + Forgefiend',
  'Example unit with an unusually long name, Aethana, Creed, Bellator, Yarrick + Forgefiend'
]
const groups = [
  ['Bellator', 'Calgar', 'Ragnar', 'Aethana', 'Eldryon', 'Biovore'],
  [
    'Haarken',
    'Shadowsun',
    'Revas',
    'Aethana',
    'Yarrick',
    'Biovore',
    'Forgefiend'
  ],
  [
    'Bellator',
    'Calgar',
    'Ragnar',
    'Aethana',
    'Eldryon',
    'Biovore',
    'Forgefiend'
  ],
  ['Haarken', 'Rotbone', 'Forgefiend', 'Tyrant Guard']
]
const bosses = [
  'Magnus',
  'Riptide',
  'AvatarOfKhaine',
  'Mortarion',
  'Szarekh',
  'Ghazghkull',
  'RogalDorn',
  'ScreamerKiller'
]
const sample = bosses.flatMap((boss_type, index) =>
  Array.from({ length: 6 }, (_, i): MetaAtlasTeam => ({
    boss_type,
    rarity: 'Mythic',
    rarity_set: 'M' + (1 + (index % 5)),
    set_num: 1 + (index % 5),
    encounter_index: i === 3 ? 1 : 0,
    sub_boss_name: i === 3 ? 'Example Prime' : '',
    team_composition: teams[(index + i) % teams.length]!,
    attack_count: 198 - i * 8 - index * 7,
    damage_avg: 751430 - index * 51120 - i * 11100,
    damage_p90: i === 5 ? null : 1041000 - index * 59120 - i * 15117
  }))
)
export function developmentResponse(
  scene: string,
  url: URL,
  init: RequestInit | undefined,
  attempt: number
) {
  if (init?.method && init.method !== 'GET')
    throw new Error('Expected a roster read')
  if (url.pathname === '/api/season/latest')
    return Response.json({ season: '112' })
  if (url.pathname !== '/api/roster-development/analysis')
    throw new Error('Unexpected roster request ' + url.pathname)
  if (scene === 'retry' && attempt === 1)
    return Response.json({ error: 'Unavailable' }, { status: 503 })
  if (scene === 'restricted')
    return Response.json({ error: 'Unavailable' }, { status: 403 })
  const none = scene === 'unlinked' || scene === 'unread' || scene === 'empty'
  const previous = url.searchParams.get('season') === '111'
  const partial = scene !== 'full' && !none
  const memberRosters = (none ? [] : groups).map(
    (units) => new Set(units.map(normalizeUnitName))
  )
  const roster = new Set(memberRosters.flatMap((member) => [...member]))
  const data = analyzeRoster({
    memberRosters,
    roster,
    teams: scene === 'unavailable' || previous ? [] : sample
  })
  return Response.json({
    guild_code: 'EXAMPLE',
    season: url.searchParams.get('season') || '112',
    ...data,
    hero_icons: icons,
    summary: {
      members_total: scene === 'empty' ? 0 : scene === 'full' ? 4 : 6,
      members_with_roster: memberRosters.length,
      members_with_api_key: scene === 'unread' ? 4 : none ? 0 : partial ? 5 : 4,
      hero_count: roster.size,
      missing_heroes: data.gaps.length,
      meta_teams_analyzed: data.meta_teams_analyzed,
      roster_complete: scene === 'full',
      partial_roster: partial,
      roster_coverage_pct: none ? 0 : partial ? 67 : 100
    },
    warnings: scene === 'unavailable' ? ['Meta Atlas data unavailable.'] : []
  })
}

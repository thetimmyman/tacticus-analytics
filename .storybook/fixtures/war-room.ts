import { personalRoom } from './war-room-forms'
import { reportSnapshot } from './war-room-snapshot'
import type {
  WarRoomData,
  MetaTeam,
  TeamReadiness,
  HeroUsage
} from '@/app/(dashboard)/war-room/types'
import { getRankName } from '@/app/lib/tacticus/ranks'
import { personalRoster, personalCatalog } from './personal-lineups'

const prefix = 'ui-war-room--'
export function warRoomScene() {
  const id = new URLSearchParams(window.location.search).get('id') ?? ''
  return id.startsWith(prefix) ? id.slice(prefix.length) : ''
}

const extra = [
  ['thousInfernalMaster', 'Abraxas'],
  ['admecManipulus', 'Actus'],
  ['thousAhriman', 'Ahriman'],
  ['necroSpyder', 'Aleph-Null'],
  ['blackTerminator', 'Angrax'],
  ['necroOverlord', 'Anuphet'],
  ['blackPossession', 'Archimatos'],
  ['spaceRockfist', 'Arjac'],
  ['tauAunShi', 'Aun’shi'],
  ['darkaAzrael', 'Azrael'],
  ['darkaTerminator', 'Baraqiel'],
  ['admecMarshall', 'Tan Gi’da'],
  ['admecDominus', 'Vitruvius'],
  ['blackAbaddon', 'Abaddon'],
  ['genesKelermorph', 'Judh'],
  ['genesPrimus', 'Isaak'],
  ['genesMagus', 'Xybia'],
  ['tauMarksman', 'Sho’syl'],
  ['emperLucius', 'Lucius'],
  ['adeptCelestine', 'Celestine'],
  ['bloodMephiston', 'Mephiston'],
  ['necroReanimator', 'Reanimator']
] as const

export function roomCatalog() {
  const data = [
    ...personalCatalog.filter(
      (row) => !row.unit_id.startsWith('example-guest-')
    ),
    ...extra.map(([unit_id, display_name], i) => ({
      unit_id,
      display_name,
      category: unit_id === 'necroReanimator' ? 'MOW' : 'Hero',
      id: 100 + i,
      web_icon_url: null,
      game_id: 'extra-' + i
    }))
  ]
  return { select: () => ({ order: async () => ({ data, error: null }) }) }
}
const time = '2026-10-04T10:00:00Z'
const alpha = [
  'ultraInceptorSgt',
  'ultraCalgar',
  'spaceBlackmane',
  'eldarAutarch',
  'tauCrisis'
]
const mech = [
  'admecMarshall',
  'admecDominus',
  'eldarMauganRa',
  'blackAbaddon',
  'eldarAutarch'
]
const swarm = [
  'genesKelermorph',
  'genesPrimus',
  'genesMagus',
  'tauMarksman',
  'emperLucius'
]
const wall = [
  'adeptCelestine',
  'tauCrisis',
  'genesPrimus',
  'bloodMephiston',
  'genesKelermorph'
]
const fast = [
  'eldarFarseer',
  'eldarJainZar',
  'ultraTigurius',
  'necroDestroyer',
  'eldarMauganRa'
]
const many = [
  ...alpha,
  ...fast,
  'orksBigMek',
  'orksRuntherd',
  'adeptCelestine',
  'bloodMephiston'
]
const own = 'EXAMPLE'
const other = 'PARTNER'
const guid = (i: number) =>
  '00000000-0000-4000-8000-' + String(i).padStart(12, '0')
type RoomOptions = {
  machine?: string
  notes?: string
  target?: string
  flex?: number
  defense?: boolean
  partner?: boolean
}
function formation(
  index: number,
  name: string,
  heroes: string[],
  opt: RoomOptions = {}
): MetaTeam {
  return {
    id: guid(index),
    name,
    guild_code: opt.partner ? other : own,
    side: opt.defense ? 'defense' : 'offense',
    priority: index > 4 ? null : index,
    notes: opt.notes ?? null,
    use_against: opt.target ?? null,
    heroes: [
      ...heroes.map((unitId, i) => ({
        unitId,
        role: i < (opt.flex ?? 5) ? ('core' as const) : ('flex' as const)
      })),
      ...(opt.machine ? [{ unitId: opt.machine, role: 'mow' as const }] : [])
    ],
    created_at: time,
    updated_at: time
  }
}
function shared() {
  return [
    formation(1, 'Vanguard', alpha, {
      target: 'Frontline · Orks',
      notes: 'Start with Bellator. Keep Calgar within reach of the front row.',
      machine: 'blackForgefiend'
    }),
    formation(2, 'Machine choir', mech, {
      target: 'Summons',
      notes: 'Pair a support hero with each flank.',
      machine: 'necroReanimator'
    }),
    formation(3, 'Deep strike', swarm, {
      target: 'Psykers',
      notes: 'Look for an opening on the left flank.'
    }),
    formation(4, 'Swift response', fast, { target: 'Light defenses', flex: 3 }),
    formation(
      5,
      'Second wave',
      [...fast.slice(0, 3), 'orksBigMek', 'orksRuntherd'],
      { flex: 2 }
    ),
    formation(6, 'Flexible front line with extra support options', many, {
      flex: 3,
      machine: 'tyranBiovore',
      target:
        'Mixed defenses with ranged heroes in the back row and durable defenders in front',
      notes:
        'Choose two flexible heroes to finish the group. Review the available support options and enemy roster together before committing to an attack. Keep an alternative ready in case a core hero was already fielded.'
    }),
    formation(7, 'Sanctuary', wall, { defense: true }),
    formation(8, 'Spore wall', swarm, {
      defense: true,
      machine: 'tyranBiovore'
    }),
    formation(9, 'Partner formation', fast, {
      partner: true,
      flex: 4,
      notes: 'Shared with the other guilds in this cluster.'
    })
  ]
}
function availability(team: MetaTeam, rank: number): TeamReadiness {
  const floor =
    team.name === 'Vanguard' ? 14 : team.name === 'Machine choir' ? 6 : 12
  const weak = team.heroes[0]
  return {
    team_id: team.id,
    team_name: team.name,
    team_side: team.side,
    team_priority: team.priority,
    heroes: team.heroes,
    ready: floor >= rank,
    floor_rank_index: floor,
    floor_rank_name: getRankName(floor),
    weakest_unit_id: weak?.unitId ?? null,
    missing_units:
      floor < rank && weak ? [{ ...weak, owned: true, rankIndex: floor }] : []
  }
}
function usage(): HeroUsage[] {
  return [...swarm, ...alpha, ...fast, 'blackForgefiend'].flatMap(
    (unit_id, i) =>
      Array.from({ length: i === 5 ? 8 : 1 + (i % 5) }, (_, p) => ({
        unit_id,
        is_mow: unit_id === 'blackForgefiend',
        player_id: 'member-' + p,
        player_name:
          p === 7
            ? 'Example 1'
            : p === 6
              ? 'Example player with a very long display name'
              : 'Example ' + (p + 1),
        war_id: 'example-battle',
        times_fielded: 1,
        times_died: (p + i) % 3 === 0 ? 1 : 0
      }))
  )
}

export function roomData(
  teams = shared(),
  rank = 9,
  guildCode = own,
  scene = 'officer'
): WarRoomData {
  const isOwnGuild = guildCode === own
  const list = teams.filter((t) => t.guild_code === guildCode)
  const used = isOwnGuild && scene !== 'room-empty' ? usage() : []
  return {
    ownGuildCode: own,
    guildCode,
    isOwnGuild,
    minRankIndex: rank,
    guilds: [
      {
        guildCode: own,
        label: 'Example Vanguard',
        teamCount: teams.filter((t) => t.guild_code === own).length
      },
      {
        guildCode: other,
        label: 'Partner guild with a longer name',
        teamCount: teams.filter((t) => t.guild_code === other).length
      }
    ],
    teams: list,
    readiness: isOwnGuild
      ? list
          .filter((t) => t.name !== 'Second wave')
          .map((t) => availability(t, rank))
      : [],
    usage: used,
    myUsage:
      scene === 'no-personal-usage'
        ? []
        : used.filter(
            (u) => u.player_id === 'member-0' && swarm.includes(u.unit_id)
          )
  }
}

export function warRoomApi() {
  const scene = warRoomScene()
  let teams = scene === 'room-empty' ? [] : shared()
  const mine = personalRoom(scene, shared())
  let stale = scene === 'shared-conflict'
  let reports = 0
  let reads = 0,
    saves = 0
  return async (url: URL, init?: RequestInit) => {
    if (url.pathname === '/api/player/roster')
      return personalRoster(scene === 'unlinked' ? 'roster-error' : 'active')
    if (url.pathname.endsWith('/meta-insights')) {
      ++reports
      if (
        ((scene === 'snapshot-retry' || scene === 'grid-retry') &&
          reports === 1) ||
        (scene === 'grid-stale' && reports === 2)
      )
        return Response.json({ error: 'Interrupted' }, { status: 503 })
      if (scene === 'snapshot-pending' || scene === 'grid-pending')
        await new Promise((resolve) => setTimeout(resolve, 4500))
      return Response.json({
        snapshot: reportSnapshot(
          scene === 'grid-empty'
            ? 'no-snapshot'
            : scene === 'grid-unreported'
              ? 'no-cells'
              : scene
        )
      })
    }
    if (url.pathname.includes('/personal')) return mine(url, init)
    if (url.pathname !== '/api/guild-war/war-room') return Response.json({})
    const guild = url.searchParams.get('guild') || own
    if (!init?.method || init.method === 'GET') {
      ++reads
      if (
        scene === 'room-pending' ||
        (scene === 'switching' && guild === other)
      )
        await new Promise((resolve) => setTimeout(resolve, 4100))
      if (
        (scene === 'room-retry' && reads <= 2) ||
        (scene === 'rank-retry' &&
          url.searchParams.get('min_rank_index') === '16') ||
        (scene === 'partner-error' && guild === other)
      )
        return Response.json(
          { error: 'Could not load this guild.' },
          { status: 503 }
        )
      return Response.json(
        roomData(
          teams,
          Number(url.searchParams.get('min_rank_index') ?? 9),
          guild,
          scene
        )
      )
    }
    if (scene === 'save-retry' && ++saves === 1)
      return Response.json(
        { error: 'Example request interrupted.' },
        { status: 503 }
      )
    const removing = init.method === 'DELETE'
    const body = removing
      ? {
          id: url.searchParams.get('id'),
          expectedUpdatedAt: url.searchParams.get('expectedUpdatedAt')
        }
      : JSON.parse(String(init.body))
    if (init.method !== 'POST') {
      if (stale) {
        stale = false
        teams = teams.map((t) =>
          t.id === body.id
            ? {
                ...t,
                name: 'New shared version',
                updated_at: '2026-11-01T08:00:00Z'
              }
            : t
        )
      }
      if (
        !teams.some(
          (t) => t.id === body.id && t.updated_at === body.expectedUpdatedAt
        )
      )
        return Response.json({ error: 'Team changed.' }, { status: 409 })
    }
    if (init.method === 'DELETE') {
      teams = teams.filter((t) => t.id !== url.searchParams.get('id'))
      return Response.json({ success: true })
    }
    if (init.method === 'POST')
      teams.push({
        ...body,
        id: guid(20 + teams.length),
        guild_code: own,
        created_at: time,
        updated_at: time
      })
    else teams = teams.map((t) => (t.id === body.id ? { ...t, ...body } : t))
    return Response.json({
      team: teams.find((t) => t.name === body.name) ?? teams[0]
    })
  }
}

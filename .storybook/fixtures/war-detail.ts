import { activityReads } from './war-activity'
import type {
  PlayerStats,
  WarInfo,
  WarStats,
  ZoneCell
} from '@/app/(dashboard)/wars/_types'

export function detailScene() {
  const id = new URLSearchParams(window.location.search).get('id') ?? ''
  return id.startsWith('ui-war-detail--')
    ? id.slice('ui-war-detail--'.length)
    : ''
}

export function exampleWar(scene: string): WarInfo {
  const active =
    scene === 'active' || scene === 'preparation' || scene === 'pending'
  const hours =
    scene === 'preparation' ? 49 : scene === 'pending' ? -3 : active ? 13 : -72
  return {
    warId: 'example-war',
    warSlug: 'example-vs-rival',
    status: active
      ? 'in_progress'
      : scene === 'cancelled'
        ? 'cancelled'
        : 'completed',
    result:
      active || scene === 'missing' || scene === 'cancelled'
        ? null
        : scene === 'defeat'
          ? 'loss'
          : scene === 'draw'
            ? 'draw'
            : 'win',
    warSeason: 17,
    battlefieldLevel: 4,
    startTime:
      scene === 'missing'
        ? null
        : new Date(Date.now() + (hours - 60) * 3600000).toISOString(),
    endTime:
      scene === 'missing'
        ? undefined
        : new Date(Date.now() + hours * 3600000).toISOString(),
    guild: {
      guildCode: 'EXAMPLE',
      guildTag: 'EXAMPLE',
      guildName: 'Example Vanguard',
      score: scene === 'preparation' ? 0 : 48210
    },
    opponent: {
      guildCode: 'RIVAL',
      guildTag: 'RIVAL',
      guildName:
        scene === 'preparation'
          ? 'Unknown Opponent'
          : scene === 'long-name'
            ? 'Rivals with a very long guild label and one continuous word AAAAAAAAAAAAAAAAAAAAAAAAA'
            : 'Cinder Wolves',
      score:
        scene === 'missing'
          ? null
          : scene === 'draw'
            ? 48210
            : scene === 'defeat'
              ? 50630
              : scene === 'preparation'
                ? 0
                : 42530
    }
  }
}
export function exampleStats(empty: boolean): WarStats {
  if (empty)
    return {
      ourAttacks: 0,
      theirAttacks: 0,
      perfectHits: 0,
      ourWins: 0,
      theirWins: 0,
      failedHits: 0,
      winRate: 0,
      holdRate: 0,
      avgScore: 0,
      ourPoints: 0,
      theirPoints: 0
    }
  return {
    ourAttacks: 112,
    theirAttacks: 97,
    perfectHits: 27,
    failedHits: 28,
    ourWins: 84,
    theirWins: 52,
    ourPoints: 43680,
    theirPoints: 35890,
    winRate: 75,
    holdRate: 46.4,
    avgScore: 390
  }
}
export function exampleZones(): ZoneCell[] {
  return [
    'HQ',
    'Bunker1',
    'Bunker2',
    'Trenches1',
    'Armoury',
    'ComsStation',
    'LandingPad',
    'WarpRift'
  ].map((zoneType, i) => ({
    id: 'zone-' + i,
    zoneType,
    status: 'available',
    offense: {
      attacks: 21 - i * 2,
      winRate: 80 - i * 4,
      avgScore: 350 + i * 8
    },
    defense: { defends: 15 - i, holdRate: 30 + i * 6, avgConceded: 280 + i * 9 }
  }))
}

function roster(side: 'guild' | 'opponent', long: boolean): PlayerStats[] {
  const guild = side === 'guild'
  const counts = guild
    ? [10, 10, 9, 9, 8, 8, 7, 7, 6, 6, 5, 5, 4, 4, 3, 3, 2, 2, 1, 1, 1, 1, 0, 0]
    : [10, 10, 9, 9, 8, 8, 7, 7, 6, 6, 5, 4, 3, 2, 2, 1, 0, 0]
  return counts.map((total, i) => {
    const number = String(i + 1).padStart(2, '0')
    const name = (guild ? 'Example ' : 'Rival ') + number
    const failed = i % 3 === 0 ? Math.floor(total / 3) : Math.floor(total / 4)
    return {
      playerId: side + '-' + number,
      playerName:
        long && i === 1
          ? name + ' with a long label AAAAAAAAAAAAAAAAAAAAAAAAAAAA'
          : name,
      isGuildMember: guild,
      attacks: {
        total,
        wins: 0,
        losses: 0,
        points: total * (guild ? 365 : 355),
        perfect: 0,
        failed,
        winRate: 0
      },
      defenses: { total: 0, holds: 0, breaches: 0, conceded: 0, holdRate: 0 }
    }
  })
}

export function exampleBoard(scene: string) {
  const empty = scene === 'empty' || scene === 'preparation'
  return {
    guild: empty ? [] : roster('guild', scene === 'long-name'),
    opponent: empty ? [] : roster('opponent', false),
    failureDataAvailable: !empty && scene !== 'older'
  }
}

export function exampleBoardZones(scene: string): ZoneCell[] {
  if (['empty', 'preparation'].includes(scene)) return []
  return exampleZones().map((zone, i) => {
    const assignedPlayers =
      i === 0
        ? ['Example 01', 'Example 17']
        : i < 5
          ? ['Example 0' + (i + 1)]
          : []
    return {
      ...zone,
      status:
        i === 2
          ? 'destroyed'
          : assignedPlayers.length
            ? 'assigned'
            : 'available',
      assignedPlayer: assignedPlayers[0] ?? null,
      assignedPlayers,
      defense:
        i === 3 ? { defends: 0, holdRate: 0, avgConceded: 0 } : zone.defense,
      offense: i === 4 ? { attacks: 0, winRate: 0, avgScore: 0 } : zone.offense
    }
  })
}

export function examplePlayers(
  scene: string,
  side: 'guild' | 'opponent'
): PlayerStats[] {
  if (scene === 'empty') return []
  const guild = side === 'guild'
  const all = roster(side, scene === 'long-name')
  const zones = exampleZones()
  const defenseOnly = scene === 'defenders'
  const offenseOnly = scene === 'attackers'
  const hits = guild ? 112 : 97
  const other = guild ? 97 : 112
  const targetFailures = guild ? 28 : 45
  const holds = guild ? 45 : 28
  let played = 0
  let received = 0
  return all.map((player, index) => {
    const total = defenseOnly ? 0 : player.attacks.total
    const defended = offenseOnly
      ? 0
      : Math.ceil((other - received) / (all.length - index))
    const failBy = (n: number) =>
      Math.round((Math.max(0, n - 10) * targetFailures) / (hits - 10))
    const failed = failBy(played + total) - failBy(played)
    const wins = total - failed
    const holdBy = (n: number) =>
      Math.min(n, 5) +
      Math.round((Math.max(0, n - 5) * (holds - 5)) / (other - 5))
    const held = holdBy(received + defended) - holdBy(received)
    played += total
    received += defended
    const points = total * (guild ? 390 : 370)
    return {
      ...player,
      assignedZoneType:
        index === 7 ? undefined : zones[index % zones.length]?.zoneType,
      attacks: {
        total,
        wins,
        losses: failed,
        points,
        perfect: total
          ? index === 0
            ? 10
            : index === 1
              ? guild
                ? 4
                : 3
              : 0
          : 0,
        failed,
        winRate: total ? Math.round((1000 * wins) / total) / 10 : 0,
        avgScore: total ? Math.round(points / total) : 0
      },
      defenses: {
        total: defended,
        holds: held,
        breaches: defended - held,
        conceded: defended * (guild ? 370 : 390),
        holdRate: defended ? Math.round((1000 * held) / defended) / 10 : 0
      }
    }
  })
}

export function warDetailReads(test: string) {
  const activity = test.startsWith('activity-')
    ? activityReads(test)
    : undefined
  const board = test.startsWith('board-')
  const players = test.startsWith('players-')
  const scene = test.replace(/^(board|players)-/, '')
  const seen = new Set<string>()
  return (url: URL) => {
    const path = url.pathname.replace(/^\/api\/wars\/example-war/, '')
    if (
      !seen.has(path) &&
      ((scene === 'retry' &&
        path === (board ? '/board' : players ? '/players' : '')) ||
        (scene === 'stats-error' && path === '/stats') ||
        ((scene === 'zones-error' || scene === 'zone-error') &&
          path === '/zones'))
    ) {
      seen.add(path)
      return new Response(null, { status: 503 })
    }
    const empty =
      scene === 'preparation' || scene === 'cancelled' || scene === 'empty'
    switch (path) {
      case '':
        return Response.json(exampleWar(scene))
      case '/recent':
        if (activity) return activity(url)
        return new Response(null, { status: 404 })
      case '/board':
        return Response.json(exampleBoard(scene))
      case '/players':
        return Response.json(
          examplePlayers(
            scene,
            url.searchParams.get('side') === 'opponent' ? 'opponent' : 'guild'
          )
        )
      case '/stats':
        return Response.json(
          scene === 'no-defense'
            ? {
                ...exampleStats(false),
                theirAttacks: 0,
                theirWins: 0,
                theirPoints: 0,
                holdRate: 0
              }
            : exampleStats(empty)
        )
      case '/zones':
        if (board) return Response.json(exampleBoardZones(scene))
        return Response.json(
          empty
            ? []
            : scene === 'no-defense'
              ? exampleZones().map((z) => ({
                  ...z,
                  defense: { defends: 0, holdRate: 0, avgConceded: 0 }
                }))
              : exampleZones()
        )
      default:
        return new Response(null, { status: 404 })
    }
  }
}

import type { WarInfo, WarStats, ZoneCell } from '@/app/(dashboard)/wars/_types'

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

export function warDetailReads(scene: string) {
  const seen = new Set<string>()
  return (url: URL) => {
    const path = url.pathname.replace(/^\/api\/wars\/example-war/, '')
    if (
      !seen.has(path) &&
      ((scene === 'retry' && path === '') ||
        (scene === 'stats-error' && path === '/stats') ||
        (scene === 'zones-error' && path === '/zones'))
    ) {
      seen.add(path)
      return new Response(null, { status: 503 })
    }
    const empty =
      scene === 'preparation' || scene === 'cancelled' || scene === 'empty'
    switch (path) {
      case '':
        return Response.json(exampleWar(scene))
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

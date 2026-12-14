import type { WarMatch } from '@/app/(dashboard)/wars/_components/war-reports-model'

export function warReportScene() {
  const id = new URLSearchParams(window.location.search).get('id') ?? ''
  return id.startsWith('ui-war-reports--')
    ? id.slice('ui-war-reports--'.length)
    : ''
}

let attempts = 0
export function resetWarRequests() {
  attempts = 0
}

export function exampleWars(scene: string, now = Date.now()) {
  const hour = 60 * 60 * 1000
  const iso = (hours: number) => new Date(now + hour * hours).toISOString()
  const names = [
    'Verdant Watch',
    'Ember Guard',
    'Example 03',
    'Azure Phoenix',
    'Example 05',
    'Dawn Keep',
    'Northwind',
    'Crimson Tower'
  ]
  const differences = [
    1220, 1840, -3240, 0, 4320, 1760, -820, 2440, 2430, -840, 0, 880, -1240,
    630, 820, 2130, -1840, 920, -560, 770, 0, -860, -780, 720
  ]
  const history: WarMatch[] = differences.map((difference, i) => {
    const season = 17 - Math.floor((i + 2) / 6)
    const finish = -36 - 84 * i - (17 - season) * 504
    const points = 38680 - ((i * 813) % 6500)
    return {
      id: 'record-' + i,
      war_id: 'example-' + i,
      guild_code: 'EXAMPLE',
      opponent_guild_name: names[i % names.length] ?? 'Example guild',
      opponent_is_unknown: false,
      war_status: 'completed',
      guild_score: points,
      opponent_score: points - difference,
      war_result: difference === 0 ? 'draw' : difference > 0 ? 'win' : 'loss',
      war_start_date: iso(finish - 60),
      war_end_date: iso(finish),
      war_season: season,
      battlefield_level: 4 - (i % 3),
      raw_loki_data: { warNumber: 6 - ((i + 2) % 6) }
    }
  })
  const end = scene === 'preparation' ? 48 : scene === 'pending' ? -2 : 11.5
  const match: WarMatch = {
    ...history[0]!,
    id: 'current',
    war_id: 'example-current',
    war_status: 'active',
    war_result: null,
    opponent_guild_name:
      scene === 'preparation'
        ? 'Unknown Opponent'
        : scene === 'long-name'
          ? 'Example guild with an exceptionally long continuous title AAAAAAAAAAAAAAAAAAAA'
          : 'Cinder Wolves',
    guild_score: scene === 'preparation' ? 0 : 28650,
    opponent_score: scene === 'preparation' ? 0 : 26420,
    war_start_date: iso(end - 60),
    war_end_date: iso(end),
    raw_loki_data: { warNumber: 5 }
  }
  if (scene === 'empty') return []
  if (scene === 'between') return history
  if (scene === 'incomplete')
    return [
      { ...history[0]!, war_result: null, opponent_score: null },
      { ...history[1]!, opponent_guild_name: 'Unknown Opponent' },
      { ...history[2]!, guild_score: null }
    ]
  return [match, ...history]
}

export function warReportsTable(scene: string, table: string) {
  if (table !== 'guild_war_matches') return null
  let rows = exampleWars(scene)
  let status = ''
  let first = 0,
    last = 999
  const query = {
    select: () => query,
    eq(key: 'guild_code' | 'war_status', value: string) {
      if (key === 'war_status') {
        status = value
        rows = rows.filter((row) => row.war_status === value)
      }
      if (key === 'guild_code' && value !== 'EXAMPLE') rows = []
      return query
    },
    order: () => query,
    not: () => query,
    or: () => query,
    neq(key: keyof WarMatch, value: unknown) {
      rows = rows.filter((row) => row[key] !== value)
      return query
    },
    limit(n: number) {
      last = n - 1
      return query
    },
    range(start: number, end: number) {
      first = start
      last = Math.min(end, start + 9)
      return query
    },
    abortSignal: () => query,
    then(done: (value: unknown) => unknown) {
      const request = status === 'active' ? ++attempts : 0
      const fail =
        (scene === 'retry' && request === 1) ||
        (scene === 'refresh-error' && request > 1)
      return Promise.resolve({
        data: fail ? null : rows.slice(first, last + 1),
        count: rows.length,
        error: fail ? { message: 'Example interrupted' } : null
      }).then(done)
    }
  }
  return query
}

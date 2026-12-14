import { exampleWars } from './war-reports'

export function explorerScene() {
  const id = new URLSearchParams(window.location.search).get('id') ?? ''
  return id.startsWith('ui-war-explorer--') ? (id.split('--')[1] ?? '') : ''
}
let failed = false
export function resetExplorer() {
  failed = false
}

const start = Date.UTC(2026, 8, 17, 17)
const date = (index: number) => new Date(start - index * 600000).toISOString()
const zoneTypes = [
  'ComsStation',
  'HQ',
  'Bunker1',
  'MedicaeStation1',
  'SupplyDepot'
]
const names = [
  'Violet',
  'Juniper',
  'Falcon',
  'Echo',
  'Sample Pilot',
  'Zinc',
  'Lumen',
  'Azure'
]
function rowsFor(table: string, scene: string): Record<string, unknown>[] {
  if (scene === 'empty') return []
  const reports = exampleWars(
    scene === 'long' ? 'long-name' : 'overview',
    start
  )
  const current = reports[0]!
  if (table === 'guild_war_matches') {
    return [
      ...reports.map((row) => ({ ...row })),
      {
        ...current,
        id: 'cancel',
        war_id: 'example-cancel',
        opponent_guild_name: 'Dusk Guard',
        war_status: 'cancelled',
        war_result: 'win',
        guild_score: null,
        opponent_score: null,
        war_start_date: date(40000)
      }
    ]
  }
  if (table === 'guild_war_player_attempts')
    return Array.from({ length: 116 }, (_, i) => {
      const member = i % 2 === 0
      return {
        id: 'attempt-' + i,
        war_id: reports[Math.floor(i / 54)]?.war_id,
        player_name: names[i % names.length],
        attacker_guild_name: member
          ? 'Example Guild'
          : current.opponent_guild_name,
        defender_player_name: names[(i + 3) % names.length],
        attempt_number: i + 1,
        attempt_status: 'completed',
        attempt_result: i % 5 === 2 ? 'loss' : 'win',
        attempt_debuff: i % 4,
        score_earned: i % 5 === 2 ? 0 : 1800 - i * 9,
        attempt_start_time: date(i),
        is_guild_member: member,
        guild_war_zones: {
          zone_type: zoneTypes[i % zoneTypes.length],
          zone_number: (i % 15) + 1
        }
      }
    })
  if (table === 'guild_war_zones')
    return Array.from({ length: 30 }, (_, i) => ({
      id: 'zone-' + i,
      war_id: reports[Math.floor(i / 15)]?.war_id,
      zone_number: (i % 15) + 1,
      zone_type: zoneTypes[i % zoneTypes.length],
      zone_status: ['completed', 'in_progress', 'available', 'assigned'][i % 4],
      assigned_players:
        i % 4 === 2
          ? []
          : i % 3 === 0
            ? [
                'Violet',
                'Violet',
                'Example Pilot with a long name',
                'Lumen',
                'Saffron'
              ]
            : ['Falcon'],
      updated_at: date(i),
      guild_war_player_attempts:
        i % 4 === 2
          ? []
          : [
              { score_earned: 1680, is_guild_member: true },
              { score_earned: 450, is_guild_member: true },
              { score_earned: i % 2 ? 0 : 900, is_guild_member: false },
              { score_earned: null, is_guild_member: false }
            ]
    }))
  throw new Error('Unexpected war table')
}

export function explorerQuery(table: string) {
  const scene = explorerScene()
  let rows = rowsFor(table, scene)
  let startIndex = 0,
    end = 999,
    delay = 20
  const order: Array<{ key: string; ascending: boolean }> = []
  const query = {
    select: () => query,
    eq: (key: string, value: unknown) => {
      if (key === 'guild_code') {
        if (value !== 'EXAMPLE') rows = []
      } else rows = rows.filter((row) => row[key] === value)
      return query
    },
    order: (key: string, options?: { ascending: boolean }) => {
      order.push({ key, ascending: options?.ascending ?? true })
      return query
    },
    range: (from: number, to: number) => {
      startIndex = from
      end = to
      return query
    },
    or: (expression: string) => {
      const value = (expression.match(/"%(.+?)%"/)?.[1] ?? '').toLowerCase()
      if (value === 'violet') delay = 1200
      rows = rows.filter(
        (row) =>
          [
            'player_name',
            'defender_player_name',
            'attacker_guild_name',
            'zone_type'
          ].some((key) =>
            String(row[key] ?? '')
              .toLowerCase()
              .includes(value)
          ) || expression.includes('zone_type.eq.' + row.zone_type)
      )
      return query
    },
    abortSignal: () => query,
    then: async (resolve: (data: unknown) => void) => {
      performance.mark('explorer-example:' + table)
      await new Promise((done) => setTimeout(done, delay))
      if (
        !failed &&
        ((scene === 'retry' && table === 'guild_war_zones') ||
          (scene === 'incomplete' && table === 'guild_war_matches'))
      ) {
        failed = true
        return resolve({ data: null, error: { code: 'Example error' } })
      }
      rows.sort((a, b) => {
        for (const { key, ascending } of order) {
          const x = a[key],
            y = b[key]
          if (x === y) continue
          const result =
            typeof x === 'number' && typeof y === 'number'
              ? x - y
              : String(x).localeCompare(String(y))
          return ascending ? result : -result
        }
        return 0
      })
      return resolve({
        data: rows.slice(startIndex, end + 1),
        error: null,
        count: rows.length
      })
    }
  }
  return query
}

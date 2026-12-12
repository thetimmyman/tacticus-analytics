import { reportNames } from './player-reports'
import type { BattleDataRow } from '@/app/components/token-usage/types'
import type { SeasonForecastEnvelope } from '@/app/lib/season-forecast/forecast-service'

export const usageStory = () => {
  const id = new URLSearchParams(window.location.search).get('id') ?? ''
  return id.startsWith('ui-token-usage--') ? id : ''
}

const players = reportNames.map((display_name, i) => {
  const tokens_used = 21 - i,
    tokens_available = (i + 1) % 4
  return {
    player_id: 'example-player-' + i,
    display_name,
    tokens_available,
    bombs_available: i % 3,
    tokens_used,
    boss_tokens: tokens_used - Math.floor(tokens_used / 4),
    prime_tokens: Math.floor(tokens_used / 4),
    max_possible: 22,
    token_next_in_seconds:
      tokens_available === 3 ? null : 1800 + (i % 6) * 4120,
    bomb_next_in_seconds: (i + 2) * 1100,
    time_over_cap_seconds: i % 5 === 2 ? i * 12000 : 0,
    data_source: i % 3 ? 'live' : 'calculated',
    api_key_is_valid: Boolean(i % 3)
  }
})
const encounters = [
  ['Magnus', 'Mythic'],
  ['Mortarion', 'Mythic'],
  ['Szarekh', 'Legendary'],
  ['Ghazghkull', 'Legendary'],
  ['Avatar of Khaine', 'Legendary'],
  ['HiveTyrant', 'Epic'],
  ['Mortarion', 'Rare'],
  ['Szarekh', 'Uncommon'],
  ['HiveTyrant', 'Common']
] as const
function history(params: URLSearchParams) {
  const seasons = params.get('seasons')?.split(',') ?? []
  const rarity = params.get('rarities')?.split(',') ?? []
  const battles: BattleDataRow[] = []
  for (const Season of seasons)
    players.forEach((player, i) => {
      if (i > 10 && Number(Season) < 110) return
      const count =
        Season === '112'
          ? player.tokens_used
          : 13 + ((Number(Season) + i * 3) % 11)
      for (let j = 0; j < count; j++) {
        const [Name, level] = encounters[(i + j * 5) % encounters.length]!
        if (rarity.length && !rarity.includes(level)) continue
        battles.push({
          Season,
          Name,
          rarity: level,
          userId: player.player_id,
          displayName: player.display_name,
          encounterId: (j + 1) % 4 === 0 ? 1 : 0,
          loopIndex: Math.floor(j / 8),
          damageDealt: 525000 - 14000 * i + j * 8100,
          damageType: 'Battle'
        })
      }
    })
  return battles
}
const total = players.reduce((sum, p) => sum + p.tokens_available, 0)
const full = players.filter((p) => p.tokens_available === 3).length
const forecast: SeasonForecastEnvelope = {
  season: {
    number: 112,
    starts_at: '2030-01-01T00:00:00Z',
    ends_at: '2030-01-15T00:00:00Z',
    seconds_remaining: 102600
  },
  tokens: {
    available_now: total,
    yet_to_regen: 28,
    capacity: 42,
    cap_bound_players: full,
    estimated_cap_waste: full * 2
  },
  bombs: { available_now: 13, yet_to_regen: 14, capacity: 28 },
  lap_projection: {
    current_lap: 3,
    tokens_into_current_lap: 46,
    projected_lap_cost: 90,
    basis: 'last_n_laps',
    n: 2,
    projected_finish_lap: 4,
    projected_finish_pct: 0.06,
    confidence: 'medium'
  },
  per_player: players.map((p) => ({
    player_id: p.player_id,
    display_name: p.display_name,
    tokens_now: p.tokens_available,
    next_token_seconds: p.token_next_in_seconds ?? 0,
    tokens_will_regen: 2,
    tokens_at_season_end: Math.min(3, p.tokens_available + 2),
    will_cap: p.tokens_available === 3,
    estimated_cap_waste: p.tokens_available === 3 ? 2 : 0
  }))
}
export function usageRpc(name: string) {
  const id = usageStory()
  if (name === 'get_token_usage_for_guild') {
    const data = id.endsWith('--empty')
      ? []
      : players.map((p) =>
          id.endsWith('--no-availability')
            ? {
                ...p,
                tokens_available: null,
                bombs_available: null,
                time_over_cap_seconds: null
              }
            : p
        )
    return Promise.resolve(
      id.endsWith('--unavailable')
        ? { data: null, error: { message: 'Example read failed' } }
        : { data, error: null }
    )
  }
  if (name === 'get_guild_season_forecast')
    return Promise.resolve({
      data: id.endsWith('--officer') ? forecast : null,
      error: null
    })
  return null
}
export function usageRead(url: URL) {
  const { pathname: path, searchParams: params } = url,
    id = usageStory()
  if (path.endsWith('/token-alerts')) return Response.json({ enabled: true })
  if (path.endsWith('/season-forecast/outlook'))
    return Response.json({ projection: null, players: [] })
  if (id.endsWith('--unavailable')) return new Response(null, { status: 503 })
  if (path.endsWith('/token-usage/battles')) {
    if (id.endsWith('--no-history')) return new Response(null, { status: 503 })
    return Response.json(id.endsWith('--empty') ? [] : history(params))
  }
  if (path.endsWith('/guild-tokens')) {
    if (id.endsWith('--no-availability'))
      return new Response(null, { status: 503 })
    return Response.json({ players: id.endsWith('--empty') ? [] : players })
  }
  return new Response(null, { status: 404 })
}

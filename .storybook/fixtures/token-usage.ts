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
    bombs_available: i % 2,
    tokens_used,
    boss_tokens: tokens_used - Math.floor(tokens_used / 4),
    prime_tokens: Math.floor(tokens_used / 4),
    max_possible: 22,
    token_next_in_seconds:
      tokens_available === 3 ? null : 1800 + (i % 6) * 4120,
    bomb_next_in_seconds: (i + 2) * 1100,
    time_over_cap_seconds: tokens_available === 3 ? (i + 1) * 6400 : 0,
    data_source: i % 3 ? 'live' : 'calculated',
    api_key_is_valid: Boolean(i % 3),
    last_battle_time: new Date(Date.UTC(2030, 0, 13, 18 - i, 12)).toISOString(),
    battles_with_damage: tokens_used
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
const refill = (n: number) => Math.min(2, 3 - n)
const upcoming = players.reduce((sum, p) => sum + refill(p.tokens_available), 0)
const forecast: SeasonForecastEnvelope = {
  season: {
    number: 112,
    starts_at: '2030-01-01T00:00:00Z',
    ends_at: '2030-01-15T00:00:00Z',
    seconds_remaining: 102600
  },
  tokens: {
    available_now: total,
    yet_to_regen: upcoming,
    capacity: total + upcoming,
    cap_bound_players: full,
    estimated_cap_waste: players.length * 2 - upcoming
  },
  bombs: { available_now: 7, yet_to_regen: 7, capacity: 14 },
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
    tokens_will_regen: refill(p.tokens_available),
    tokens_at_season_end: Math.min(3, p.tokens_available + 2),
    will_cap: p.tokens_available === 3,
    estimated_cap_waste: 2 - refill(p.tokens_available)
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
      data: id.endsWith('--closed')
        ? {
            ...forecast,
            season: { ...forecast.season, seconds_remaining: 0 },
            tokens: { ...forecast.tokens, yet_to_regen: 0 },
            bombs: { available_now: 7, yet_to_regen: 0, capacity: 7 }
          }
        : id.endsWith('--guild-only')
          ? { ...forecast, per_player: [] }
          : id.endsWith('--officer') || id.endsWith('--pace')
            ? forecast
            : null,
      error: null
    })
  return null
}
export function usageRead(url: URL) {
  const { pathname: path, searchParams: params } = url,
    id = usageStory()
  if (path.endsWith('/player-api-key'))
    return Response.json({
      hasApiKey: id.endsWith('--needs-replacement'),
      isValid: false
    })
  if (path.endsWith('/discord/verified-members'))
    return Response.json({ members: [] })
  if (path.endsWith('/token-alerts')) return Response.json({ enabled: true })
  if (path.endsWith('/season-forecast/outlook') && id.endsWith('--pace'))
    return Response.json({
      projection: {
        guildCode: 'EXAMPLE',
        season: 112,
        generatedAt: '2030-01-13T19:30:00Z',
        secondsRemaining: 102600,
        memberCount: 14,
        seasonMaxTokensPerPlayer: 28,
        seasonBudget: 392,
        tokensUsed: 203,
        tokensRemaining: 49,
        projectedWaste: 8,
        playersAtCapRisk: 4,
        projectedForwardSpend: 41,
        confidence: 'high',
        finish: {
          stageCode: 'M1',
          bossName: 'Magnus',
          loopIndex: 4,
          pctIntoFinalStage: 0.43,
          bossesDefeatedForward: 5
        }
      },
      players: players.map((p, i) => ({
        playerId: p.player_id,
        displayName: p.display_name,
        tokensUsed: p.tokens_used,
        tokensRemaining: p.tokens_available + 2,
        projectedWaste: i >= 10 ? 2 : 0,
        atCapRisk: i >= 10
      }))
    })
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

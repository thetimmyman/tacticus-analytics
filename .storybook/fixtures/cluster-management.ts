import { clusterGuilds } from './cluster-analytics'

export function managementStory() {
  const id = new URLSearchParams(window.location.search).get('id') ?? ''
  return id.startsWith('ui-cluster-management--')
    ? (id.split('--').at(-1) ?? '')
    : ''
}

export const exampleCluster = {
  id: 'example-cluster',
  cluster_code: 'EX',
  display_name: 'Silver Constellation',
  short_name: 'SC',
  tagline: 'Eight guilds, one campaign',
  description: 'Share tactics and compare raid results across the fleet.',
  logo_url: null,
  banner_url: null,
  primary_color: '#244d99',
  secondary_color: '#263860',
  accent_color: '#dd9640',
  discord_server_id: null,
  discord_invite_url: null,
  website_url: null,
  time_zone: 'UTC',
  primary_language: 'en',
  public_notes: 'Ask your guild leader to join.',
  cluster_stats: {}
}

export const managedGuilds = clusterGuilds.map((guild, i) => ({
  ...guild,
  has_api_key: i !== 3,
  api_key_is_valid: i === 3 ? null : i !== 1,
  api_key_last_validated: i === 3 ? null : '2026-07-24T16:10:00Z',
  API_Owner: i === 3 ? null : 'Example member ' + (i + 1),
  enabled: i !== 4,
  GR_Ranking: i === 3 ? null : 29 + i * 65,
  GW_Ranking: i > 3 ? null : 37 + i * 32,
  token_offender_threshold: 10,
  token_abuser_threshold: 15,
  cluster_code: 'EX'
}))

function invite(id: number) {
  return {
    id,
    invite_code: 'EXAMPLE-INVITE-' + id,
    created_at: '2026-07-24T12:00:00Z',
    expires_at: null,
    max_uses: 5,
    current_uses: 1,
    is_active: true
  }
}

export function managementReads(scene: string) {
  let attempts = 0
  let deliveryAttempts = 0
  const guilds = scene === 'empty' ? [] : managedGuilds
  return (url: URL) => {
    const ok = (data: unknown) => Response.json({ success: true, data })
    const error = () =>
      Response.json(
        { success: false, error: 'Example request interrupted' },
        { status: 503 }
      )
    switch (url.pathname) {
      case '/api/cluster/guilds':
        return scene === 'retry' && attempts++ === 0 ? error() : ok({ guilds })
      case '/api/cluster/discord-links':
        return scene === 'discord-error'
          ? error()
          : ok({
              guilds: guilds.map((row, i) => ({
                guildCode: row.guild_code,
                displayName: row.display_name,
                discordLink:
                  i % 2
                    ? null
                    : {
                        discord_guild_id: 'example-channel-' + i,
                        linked_at: '2026-07-24T12:30:00Z',
                        linked_by_user_id: null,
                        invited_with_code: null
                      },
                invites:
                  i === 1
                    ? [invite(2), { ...invite(3), current_uses: 5 }]
                    : i === 3
                      ? [{ ...invite(4), expires_at: '2026-08-01T12:00:00Z' }]
                      : []
              })),
              clusterInvites: []
            })
      case '/api/guild/check-status':
        return Response.json({ exists: false })
      case '/api/webhooks/save': {
        if (scene === 'webhooks-error' && deliveryAttempts++ === 0)
          return error()
        const cluster = url.searchParams.has('cluster_id')
        const types = cluster
          ? [
              'overall_leaderboard',
              'prime_leaderboard',
              'daily_summary',
              'technical_summary'
            ]
          : ['leaderboard', 'herald']
        return Response.json({
          success: true,
          webhooks: types.map((type, i) => ({
            id: 'example-hook-' + type,
            webhook_type: type,
            enabled: i !== 1,
            webhook_url: '••••',
            description: null,
            thread_id: type === 'overall_leaderboard' ? '1234' : null,
            last_tested: i === 0 ? '2026-07-24T12:30:00Z' : null
          }))
        })
      }
      default:
        return new Response(null, { status: 404 })
    }
  }
}

import type {
  GuildSettingsRecord,
  UpdateGuildSettingsInput
} from '@/app/lib/services/guild-settings-service'

export function settingsScene() {
  const id = new URLSearchParams(window.location.search).get('id') ?? ''
  return id.startsWith('ui-guild-settings--') ? id : ''
}
const scene = (name: string) => settingsScene().endsWith('--' + name)
const since = (minutes: number) =>
  new Date(Date.now() - 60000 * minutes).toISOString()

export function exampleSettings(): GuildSettingsRecord {
  const fresh = scene('new-guild')
  const linked = !fresh && !scene('unlinked')
  return {
    id: 1,
    guild_code: 'EXAMPLE',
    guild_tag: 'EXAMPLE',
    display_name: scene('officer')
      ? 'Example Vanguard with a long guild name'
      : 'Example Vanguard',
    enabled: !fresh,
    GR_Ranking: 2,
    GW_Ranking: 5,
    gr_ranking: 2,
    gw_ranking: 5,
    token_offender_threshold: 10,
    token_abuser_threshold: 15,
    apply_token_offender_filtering: true,
    primary_assignment_tokens: 2,
    secondary_assignment_tokens: 1,
    discord_webhook_enabled: linked,
    API_Owner: fresh ? null : 'Example Atlas',
    api_key_is_valid: fresh ? null : !scene('failed'),
    api_key_last_validated: fresh ? null : since(135),
    cluster_id: linked ? 'sample-group' : null,
    cluster_code: linked ? 'EXGROUP' : null,
    cluster_role: linked ? 'member' : null,
    tagline: fresh ? null : 'All hands on the final lap',
    description: fresh ? null : 'A training guild for new raid teams.',
    logo_url: null,
    timezone: 'UTC',
    theme_preset: 'default',
    last_successful_sync: fresh ? null : since(scene('failed') ? 3000 : 23),
    social_links: null,
    explore_privacy_mode: ['public'],
    explore_obfuscation_percent: 10,
    created_at: since(45000),
    updated_at: since(120),
    hasEncryptedApiKey: !fresh
  }
}

export function settingsTable(table: string) {
  const result = (data: unknown) =>
    Promise.resolve(
      scene('failed')
        ? { data: null, error: new Error('Example service unavailable') }
        : { data, error: null }
    )
  if (table === 'guild_config')
    return {
      select: () => ({
        eq: () => ({
          maybeSingle: () =>
            result({
              display_name: 'Example Vanguard',
              guild_tag: 'EXAMPLE',
              guild_code: 'EXAMPLE',
              notifications_enabled: true,
              mention_roles_as_text: false,
              combine_prime_deaths: true,
              defeat_alerts_enabled: true,
              bomb_alert_enabled: !scene('new-guild'),
              bomb_alert_overkill_threshold: 0.8,
              bomb_alert_role_id: null,
              guild_level: 30,
              bomb_alert_ping_holders: false,
              compact_availability_posts: false,
              herald_default_role_id: null
            })
        })
      })
    }
  if (table === 'discord_invite_codes')
    return {
      select: () => ({
        eq: () => ({
          order: () =>
            result(
              scene('new-guild')
                ? []
                : [
                    {
                      id: 3,
                      invite_code: 'EXAMPLE1',
                      created_at: since(360),
                      expires_at: since(-3000),
                      current_uses: 0,
                      max_uses: 1,
                      is_active: true
                    }
                  ]
            )
        })
      })
    }
  if (table === 'discord_server_guilds')
    return {
      select: () => ({
        eq: () => ({
          eq: () =>
            result(
              scene('new-guild')
                ? []
                : [
                    {
                      discord_guild_id: 'example-room',
                      linked_at: since(58000),
                      is_active: true
                    }
                  ]
            )
        })
      })
    }
  return null
}
export function settingsRead(url: URL) {
  if (scene('failed')) return new Response(null, { status: 503 })
  switch (url.pathname) {
    case '/api/clusters/join':
      return Response.json(
        url.searchParams.get('invite_code') === 'EXAMPLE'
          ? {
              valid: true,
              cluster: {
                cluster_code: 'EXGROUP',
                display_name: 'Example Alliance',
                max_guilds: 10
              }
            }
          : { valid: false, error: 'Invalid invite code' }
      )
    case '/api/cluster/info':
      return Response.json({
        success: true,
        data: {
          cluster_code: 'EXGROUP',
          display_name: 'Example Alliance',
          description: 'An example training group.'
        }
      })
    case '/api/guild-roles/config':
      return Response.json({
        auto_role_assign_enabled: false,
        auto_role_assign_tier: 'strong',
        thresholds: { optimal: 95, strong: 75, suitable: 60 }
      })
    case '/api/webhooks/save':
      return Response.json({
        webhooks: scene('new-guild')
          ? []
          : [
              {
                id: 'example-room',
                webhook_type: 'leaderboard',
                webhook_url: '••••',
                enabled: true,
                last_tested: since(250),
                description: null
              }
            ]
      })
    default:
      return new Response(null, { status: 404 })
  }
}

// Only simulated profile settings are reflected back to the panel. No outbound actions.
export async function saveGuildSettingsAction(input: UpdateGuildSettingsInput) {
  if (scene('save-error'))
    return { success: false, error: 'Settings could not be saved. Try again.' }
  return {
    success: true,
    data: {
      ...exampleSettings(),
      enabled: input.enabled,
      tagline: input.tagline,
      description: input.description,
      logo_url: input.logoUrl,
      timezone: input.timezone,
      theme_preset: input.themePreset,
      social_links: input.socialLinks,
      explore_privacy_mode: input.explorePrivacyMode,
      explore_obfuscation_percent: input.exploreObfuscationPercent
    }
  }
}

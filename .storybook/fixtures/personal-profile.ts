// Synthetic profile data only. Simulated edits stay inside this example.
import { DEFAULT_TOKEN_ALERT_PREFS } from '@/app/lib/token-alerts/preferences-defaults'

const prefix = 'ui-personal-profile--'
export function profileScene() {
  const id = new URLSearchParams(window.location.search).get('id') ?? ''
  return id.startsWith(prefix) ? id.slice(prefix.length) : ''
}

let grantAttempts = 0
export function profileGrants() {
  const scene = profileScene()
  if (!scene) return null
  if (scene === 'retry' && grantAttempts++ === 0)
    return { data: null, error: { message: 'Example failure' } }
  const long = scene === 'long-labels'
  return {
    data:
      scene === 'empty'
        ? []
        : [
            {
              client: {
                id: 'example-client',
                name: long
                  ? 'ExampleAssistantWithAnExceptionallyLongUnbrokenDisplayName'
                  : 'Example Assistant',
                uri: long
                  ? 'https://exceptionally-long-example-name-for-an-app.example.invalid'
                  : 'https://assistant.example.invalid',
                logo_uri: ''
              },
              scopes: ['openid', 'email'],
              granted_at: '2026-01-02T03:04:05Z'
            }
          ],
    error: null
  }
}

const raids = [
  ['Mortarion', 'Mortarion', 'Typhus', 'Example support'],
  ['BelisariusRW', 'Belisarius Cawl', 'Belisarius Prime', 'Example support'],
  ['Ghazghkull', 'Ghazghkull Thraka', 'Example guard', 'Example commander'],
  ['AvatarOfKhaine', 'Avatar of Khaine', 'Example scout', 'Example guardian'],
  ['Magnus', 'Magnus the Red', 'Example champion', 'Example escort']
]
let reads = 0,
  writes = 0
let preferences: Record<string, string> = {}
export function profileTable(table: string) {
  const scene = profileScene()
  if (!scene) return null
  const failure = { data: null, error: { message: 'Example failure' } }
  if (table === 'guild_config' || table === 'guild_themes') {
    const lookup = {
      eq: () => lookup,
      maybeSingle: async () => {
        if (scene === 'themes-pending')
          await new Promise((resolve) => setTimeout(resolve, 2000))
        return { data: null, error: null }
      }
    }
    return { select: () => lookup }
  }
  if (table === 'boss_mapping') {
    const data =
      scene === 'no-bosses'
        ? []
        : raids.flatMap(([boss_type, ...names]) =>
            names.map((boss_name, encounter_index) => ({
              boss_type,
              encounter_index,
              boss_name:
                scene === 'long-labels' && boss_name === 'Typhus'
                  ? 'ExamplePrimeWithAnExceptionallyLongUnbrokenDisplayLabel'
                  : boss_name
            }))
          )
    return { select: () => ({ order: async () => ({ data, error: null }) }) }
  }
  if (table !== 'player_mapping' && table !== 'current_user_player_mapping')
    return null
  const read = {
    eq: () => read,
    single: async () => {
      if (scene === 'boss-read-retry' && reads++ === 0) return failure
      if (scene === 'boss-pending')
        await new Promise((resolve) => setTimeout(resolve, 4500))
      return { data: { boss_preferences: preferences }, error: null }
    }
  }
  return {
    select: () => read,
    update: (values: {
      theme_preference?: string
      boss_preferences?: Record<string, string>
    }) => {
      const { boss_preferences, theme_preference } = values
      const write = {
        eq: () => write,
        select: async () => {
          if (scene.startsWith('editor')) {
            if (scene === 'editor-retry' && writes++ === 0)
              return { data: [], error: null }
            if (scene === 'editor-pending')
              await new Promise((resolve) => setTimeout(resolve, 2800))
            return { data: [values], error: null }
          }
          if (theme_preference) {
            if (scene === 'themes-retry' && writes++ === 0)
              return { data: [], error: null }
            return { data: [{ theme_preference }], error: null }
          }
          if (scene === 'boss-save-retry' && writes++ === 0) return failure
          if (scene === 'boss-missing') return { data: [], error: null }
          preferences = { ...boss_preferences }
          return { data: [{ boss_preferences: preferences }], error: null }
        }
      }
      return write
    }
  }
}

export function profilePasswordResult(action: 'change' | 'reset') {
  const scene = profileScene()
  if (!scene.startsWith('password-')) return null
  if (scene === 'password-failure')
    return {
      error: { code: action === 'reset' ? 'unavailable' : 'weak_password' }
    }
  return { error: null }
}

export function profileApi() {
  grantAttempts = 0
  const scene = profileScene()
  reads = 0
  writes = 0
  preferences =
    scene === 'fresh'
      ? {}
      : scene === 'boss-legacy'
        ? {
            Mortarion: 'preferred',
            main_Mortarion: 'avoid',
            'main_Belisarius Cawl': 'preferred',
            'main_Example earlier boss': 'avoid'
          }
        : {
            main_Mortarion: 'preferred',
            side_Typhus: 'avoid',
            'side_Example support': 'preferred'
          }
  let joined = false
  const calls = new Map<string, number>()
  return async (url: URL, init?: RequestInit) => {
    const path = url.pathname
    const attempt = (calls.get(path) ?? 0) + 1
    calls.set(path, attempt)
    const unready = () =>
      Response.json(
        { error: { message: 'Example service unavailable. Try again.' } },
        { status: 503 }
      )

    if (scene.startsWith('password-') && init?.method === 'POST') {
      if (path === '/api/auth/login') {
        if (scene === 'password-retry' && attempt === 1)
          return Response.json({ success: false }, { status: 401 })
        if (scene === 'password-pending')
          await new Promise((resolve) => setTimeout(resolve, 3200))
        return Response.json({
          success: true,
          mfaRequired: scene === 'password-code'
        })
      }
      if (path === '/api/auth/mfa/verify') {
        if (attempt === 1)
          return Response.json(
            { error: { code: 'mfa_verification_failed' } },
            { status: 400 }
          )
        return Response.json({ success: true })
      }
    }
    if (path === '/api/user/token-alerts') {
      if (scene === 'desktop' || scene === 'alerts-off')
        return Response.json({ available: false })
      if (scene === 'retry' && attempt === 1) return unready()
      const saving = init?.method === 'PUT'
      if (saving && attempt === 2 && scene === 'alerts-retry') return unready()
      if (saving && scene === 'alerts-link')
        return Response.json({ available: false }, { status: 409 })
      if (scene === 'pending')
        await new Promise((resolve) => setTimeout(resolve, 4100))
      const linked = !['empty', 'link-required'].includes(scene)
      const custom = scene === 'long-labels'
      const selected = linked && scene !== 'fresh'
      const prefs = saving
        ? JSON.parse(String(init.body))
        : {
            ...DEFAULT_TOKEN_ALERT_PREFS,
            alert_on_full: selected,
            alert_on_full_repeat_hours: custom ? 13 : null,
            alert_before_full: selected,
            alert_before_burn: custom,
            alert_before_full_minutes: custom ? 75 : 120,
            quiet_hours_start: selected ? 22 : null,
            quiet_hours_end: selected ? 7 : null,
            quiet_hours_timezone: selected
              ? custom
                ? 'America/North_Dakota/New_Salem'
                : 'America/New_York'
              : null,
            alert_before_quiet_hours: custom,
            alert_on_bomb_ready: custom,
            alert_before_bomb_ready: custom
          }
      return Response.json({
        available: true,
        linked,
        prefs,
        dmBlocked: scene === 'blocked' && !saving,
        botInstalled: !['no-bot', 'bot-setup'].includes(scene),
        canSetupBot: scene === 'bot-setup'
      })
    }
    if (path === '/api/meta-teams') {
      if (scene === 'retry' && attempt === 1) return unready()
      const teams = [
        'Mechanical',
        'Multi-hit',
        'Psyker',
        'Neurothrope',
        'AdMech'
      ].map((name, index) => ({
        id: 'example-team-' + index,
        team_name:
          index === 0 && scene === 'long-labels'
            ? 'ExampleTeamWithAnUnusuallyLongUnbrokenName'
            : name,
        description: index === 0 ? 'Fast attacks with mechanical units' : null,
        sort_order: index
      }))
      return Response.json({
        success: true,
        teams: scene === 'fresh' ? [] : teams
      })
    }
    if (path === '/api/player-meta-roles') {
      if (scene === 'teams-retry' && attempt === 2) return unready()
      if (scene === 'role-setup') joined = init?.method === 'POST'
      if (init?.method === 'DELETE') return Response.json({ success: true })
      if (init?.method === 'POST')
        return Response.json({
          success: true,
          row: JSON.parse(String(init.body))
        })
      const rows = ['self', 'leader_override', 'auto'].map((source, index) => ({
        user_id: 'example-user',
        meta_team_id: 'example-team-' + index,
        source
      }))
      return Response.json({
        success: true,
        rows: scene === 'fresh' || scene === 'role-setup' ? [] : rows
      })
    }
    if (path.startsWith('/api/gdpr/my-data')) {
      const requestId = '00000000-0000-4000-8000-000000000012'
      const root = '/api/gdpr/my-data'
      if (path === root && init?.method === 'POST') {
        if (scene === 'export-retry' && attempt === 1) return unready()
        return Response.json({
          success: true,
          requestId,
          status: scene === 'member' ? 'completed' : 'pending'
        })
      }
      if (path === root && scene === 'desktop')
        return Response.json({
          requestId,
          status: 'completed',
          downloadUrl: root + '/' + requestId + '/download'
        })
      if (path === root + '/' + requestId) {
        if (scene === 'export-retry' && attempt === 1) return unready()
        if (scene === 'export-pending' && attempt === 1)
          return Response.json({ requestId, status: 'processing' })
        if (scene === 'export-failed')
          return Response.json({ requestId, status: 'failed' })
        return Response.json({
          requestId,
          status: 'completed',
          downloadUrl:
            scene === 'desktop'
              ? path + '/download'
              : 'https://data.example.invalid/export.json',
          expiresAt:
            scene === 'export-expired'
              ? '2000-01-01T00:00:00Z'
              : new Date(Date.now() + 7 * 86400000).toISOString()
        })
      }
      return unready()
    }
    if (path === '/api/profile/change-player-id' && init?.method === 'POST') {
      if (scene === 'editor-retry' && attempt === 1) return unready()
      if (scene === 'editor-pending')
        await new Promise((resolve) => setTimeout(resolve, 2800))
      return Response.json({
        success: true,
        apiKeyStored: scene !== 'editor-partial'
      })
    }
    if (path === '/api/player-api-key' && init?.method === 'POST') {
      if (scene === 'key-retry' && attempt === 1) return unready()
      return Response.json({ success: true, playerName: 'Example player' })
    }
    if (path === '/api/player-api-key' && init?.method === 'DELETE') {
      if (scene === 'unlink-retry' && attempt === 1) return unready()
      return Response.json({ success: true })
    }
    if (
      path === '/api/player/lifetime-stats' ||
      path === '/api/player/mentions-received'
    ) {
      if (scene === 'pending')
        await new Promise((resolve) => setTimeout(resolve, 4500))
      if (scene === 'retry' && attempt === 1) return unready()
      const empty = scene === 'empty'
      const long = scene === 'long-labels'
      if (path.endsWith('lifetime-stats') && scene === 'activity-unlinked')
        return Response.json({ linked: false })
      if (path.endsWith('lifetime-stats'))
        return Response.json({
          seasonsParticipated: empty ? 0 : 17,
          lordsFelled: empty ? 0 : 36,
          submissionCount: empty ? 0 : 942,
          guildWarsParticipated: empty ? 0 : 38,
          bestDamage: empty
            ? null
            : {
                damage: long ? 1234567890 : 2874145,
                bossName: long
                  ? 'ExampleBossWithAnUnusuallyLongNameThatShouldWrap'
                  : 'Ghazghkull'
              }
        })
      if (scene === 'role-setup')
        return Response.json(
          joined
            ? { mentions: [{ role: 'Neurothrope', count: 7 }] }
            : { mentions: [], reason: 'no-teams' }
        )
      if (scene === 'role-unmapped')
        return Response.json({ mentions: [], reason: 'no-mapping' })
      if (scene === 'role-zero')
        return Response.json({ mentions: [{ role: 'Mechanical', count: 0 }] })
      if (scene === 'role-unavailable' || empty)
        return Response.json({
          mentions: [],
          reason: empty ? 'no-guild' : 'no-history'
        })
      return Response.json({
        mentions: [
          {
            role: long
              ? 'ExampleRoleWithAnUnusuallyLongNameThatShouldWrap'
              : 'Mechanical',
            count: 13
          },
          { role: 'Multi-hit', count: 8 },
          { role: 'Psyker', count: 3 },
          { role: 'Example role', count: 0 }
        ]
      })
    }
    return unready()
  }
}

// Synthetic profile data only. Simulated edits stay inside this example.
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

export function profileApi() {
  grantAttempts = 0
  const scene = profileScene()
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
      return Response.json({
        mentions: empty
          ? []
          : [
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

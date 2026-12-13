// Synthetic profile data only. Simulated edits stay inside this example.
const prefix = 'ui-personal-profile--'
export function profileScene() {
  const id = new URLSearchParams(window.location.search).get('id') ?? ''
  return id.startsWith(prefix) ? id.slice(prefix.length) : ''
}

export function profileApi() {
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

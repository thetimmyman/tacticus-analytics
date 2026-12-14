const exampleMatch = {
  war_id: 'example-war',
  war_status: 'completed',
  opponent_guild_name: 'Example North',
  guild_score: 168200,
  opponent_score: 155620,
  war_season: 34,
  zones: [
    {
      zone_number: 1,
      zone_type: 'Trenches1',
      zone_status: 'completed',
      attempts: [
        {
          player_id: 'example-player',
          player_name: 'Example Player',
          attempt_number: 1,
          attempt_status: 'success'
        }
      ]
    }
  ],
  participation: [{ user_id: 'example-player' }]
}

export async function exampleTransfer(
  scene: string,
  url: URL,
  init?: RequestInit
) {
  if (url.pathname === '/api/guild-war/export') {
    if (scene === 'export-error') return new Response(null, { status: 502 })
    if (scene === 'export-empty') return Response.json({ wars: [] })
    const count = Math.min(4, Number(url.searchParams.get('limit') || 1))
    const wars = Array.from({ length: count }, (_, i) => ({
      ...exampleMatch,
      war_id: 'example-war-' + i,
      opponent_guild_name: 'Example Guild ' + (i + 1)
    }))
    if (scene === 'archive-only')
      return Response.json({
        wars: [
          {
            ...exampleMatch,
            zones: exampleMatch.zones.map((zone) => ({
              ...zone,
              attempts: Array(51).fill(zone.attempts[0])
            }))
          }
        ]
      })
    return Response.json({ wars })
  }
  if (
    url.pathname !== '/api/guild-war/import' ||
    init?.method !== 'POST' ||
    typeof init.body !== 'string'
  )
    return new Response(null, { status: 400 })
  const body = JSON.parse(init.body)
  if (body.guild_code !== 'EXAMPLE' || !body.data)
    return new Response(null, { status: 400 })
  if (scene === 'import-error')
    return new Response('<html>Example error</html>', { status: 502 })
  if (scene === 'import-pending')
    await new Promise((resolve) => setTimeout(resolve, 3400))
  if (scene === 'partial-import')
    return Response.json({
      success: false,
      message:
        'One attempt could not be saved. Check the report and try again.',
      counts: { wars: 1, zones: 1, attempts: 0, participation: 1 }
    })
  if (
    scene === 'override' &&
    (body.overrides?.war_number !== 4 || body.overrides?.war_season !== 34)
  )
    return Response.json({
      success: false,
      message: 'Expected a season and war adjustment.'
    })
  return Response.json({
    success: true,
    message: 'Imported the report.',
    counts: { wars: 1, zones: 1, attempts: 1, participation: 1 }
  })
}

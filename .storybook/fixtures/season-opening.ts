import type { ClaimSlot, SeasonStartBoard } from '@/app/lib/season-start/claims'
import { slotKey } from '@/app/lib/season-start/claims'

const bosses = [
  [
    'Hive Tyrant',
    'Mortarion',
    'Ghazghkull Thraka',
    'Szarekh',
    'Magnus the Red'
  ],
  ['Avatar of Khaine', 'Riptide', 'Mortarion', 'Magnus the Red', 'Hive Tyrant'],
  ['Ghazghkull Thraka', 'Szarekh', 'Avatar of Khaine', 'Riptide', 'Mortarion']
]
export function exampleOpening(scene: string): SeasonStartBoard {
  const names = [
    'Example Atlas',
    'Example Cedar',
    'Example North',
    'Example Vanguard with a long display name',
    'Example Vale',
    'Example Finn',
    'Example Spring',
    'Example Delta',
    'Example Dawn',
    'Example Gale',
    'Example Forge',
    'Example Quartz',
    'Example Rose',
    'Example Moss',
    'Example Moon',
    'Example Lake'
  ]
  const slots: ClaimSlot[] = bosses.flatMap((names, index) =>
    names.map((bossName, set) => ({
      tier: (index + 1) as ClaimSlot['tier'],
      set,
      bossName
    }))
  )
  const roster = names.map((name, i) => ({
    name,
    playerId: 'example-member-' + i
  }))
  const canManage = !['member', 'claimed', 'observer'].includes(scene)
  const claims = (
    scene === 'full'
      ? slots
      : scene === 'empty'
        ? []
        : slots.filter((_, i) => [1, 3, 6, 7, 9, 12].includes(i))
  ).map(({ tier, set }, i) => {
    const member = roster[scene === 'claimed' || scene === 'full' ? i : i + 1]!
    return {
      tier,
      set,
      playerId: member.playerId,
      playerName: member.name,
      assigned: i % 3 === 2
    }
  })
  return {
    season: 112,
    slots: scene === 'empty' ? [] : slots,
    me: scene === 'observer' ? null : roster[0]!.playerId,
    canManage,
    roster: canManage ? roster : [],
    claims
  }
}

export function openingApi(scene: string) {
  const board = exampleOpening(scene)
  let failed = scene === 'failed' ? 2 : 0
  let loaded = false
  return (url: URL, method: string, init?: RequestInit) => {
    const fail = (status: number, error: string) =>
      Response.json({ error }, { status })
    if (!url.pathname.endsWith('/season-start'))
      return new Response(null, { status: 405 })
    if (method === 'GET') {
      if (scene === 'stale' && loaded)
        return fail(503, 'Board refresh interrupted')
      if (failed > 0) {
        failed--
        return fail(503, 'Board unavailable')
      }
      loaded = true
      return Response.json({ board })
    }
    if (scene === 'blocked')
      return fail(409, 'This assignment could not be updated')
    if (method === 'DELETE') {
      const playerId = url.searchParams.get('playerId') ?? board.me
      const current = board.claims.find((c) => c.playerId === playerId)
      if (
        !current ||
        String(current.set) !== url.searchParams.get('set') ||
        String(current.tier) !== url.searchParams.get('tier')
      )
        return fail(409, 'That claim has changed.')
      board.claims = board.claims.filter((c) => c.playerId !== playerId)
      return Response.json({ ok: true })
    }
    if (method === 'POST') {
      const body = JSON.parse(String(init?.body))
      const playerId = body.playerId ?? board.me
      if (
        board.claims.some(
          (c) => slotKey(c) === slotKey(body) || playerId === c.playerId
        )
      )
        return fail(409, 'Claim unavailable')
      const member =
        scene === 'race'
          ? board.roster.find(
              (m) =>
                !board.claims.some((c) => c.playerId === m.playerId) &&
                m.playerId !== playerId
            )
          : board.roster.find((m) => m.playerId === playerId)
      board.claims.push({
        tier: body.tier,
        set: body.set,
        playerId: member?.playerId ?? playerId,
        playerName: member?.name ?? 'Example Atlas',
        assigned: !!body.playerId
      })
      return scene === 'race'
        ? fail(409, 'Someone else has already claimed that boss')
        : Response.json({ ok: true })
    }
    return new Response(null, { status: 405 })
  }
}

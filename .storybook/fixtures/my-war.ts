import type { MyAttack, MyAttacksPage } from '@/app/lib/war/my-attacks'
import { sampleBattles } from './war-activity'

export function myWarReads(scene: string) {
  const all = sampleBattles('all').map((row, i): MyAttack => {
    const older = i === 3 || scene === 'legacy'
    const lost = i === 1 || i === 6 || i === 8 || i === 10
    const opponent =
      i < 3
        ? 'Cinder Wolves'
        : i < 6
          ? 'Ember Guard'
          : i < 9
            ? 'Sable Watch'
            : 'Dusk Legion'
    return {
      id: 'example-' + i,
      warId: 'report-' + Math.floor(i / 3),
      opponentGuildName: older
        ? null
        : scene === 'long-name' && i === 0
          ? 'Sample company with a very long name ' + 'X'.repeat(40)
          : opponent,
      defenderName: older ? null : 'Rival ' + String(i + 1).padStart(2, '0'),
      time: older
        ? null
        : new Date(
            Date.UTC(2026, 4, 30 - Math.floor(i / 3) * 7, 18, 30 - i)
          ).toISOString(),
      outcome: older ? 'unknown' : lost ? 'loss' : 'win',
      score: older ? null : lost ? (i === 1 ? 125 : 0) : 1200 - i * 25,
      zoneType: older ? null : row.zoneType,
      attackerUnits: older ? [] : row.attackerUnits,
      defenderUnits: older
        ? []
        : row.defenderUnits.map((unit, j) => ({
            ...unit,
            remainingHp: lost && j < 2 ? 1400 : null
          }))
    }
  })
  let failed = false
  return (url: URL) => {
    if (url.pathname !== '/api/wars/my-attacks')
      return new Response(null, { status: 404 })
    if (scene === 'loading') return new Promise<Response>(() => {})
    const offset = Number(url.searchParams.get('offset') ?? 0)
    if (
      scene === 'unavailable' ||
      (!failed && (scene === 'retry' || (scene === 'partial' && offset > 0)))
    ) {
      failed = true
      return new Response(null, { status: 503 })
    }
    const linked = scene !== 'not-linked'
    const rows = linked && scene !== 'empty' ? all : []
    const start = scene === 'stalled' ? 0 : offset
    const result = Response.json({
      linked,
      attacks: rows.slice(start, start + 4),
      hasMore: start + 4 < rows.length
    } satisfies MyAttacksPage)
    if (scene === 'delayed' && offset > 0)
      return new Promise<Response>((resolve) =>
        window.setTimeout(() => resolve(result), 900)
      )
    return result
  }
}

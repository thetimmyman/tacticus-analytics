import type { RecentAttempt, Unit } from '@/app/(dashboard)/wars/_types'
import { exampleTeam } from './officer-review'

export const sampleHeroes = exampleTeam.map((hero, i) => ({
  ...hero,
  unit_id: 'example-unit-' + i,
  category: 'Hero'
}))
const squad = (offset: number, survivors: number): Unit[] =>
  Array.from({ length: 5 }, (_, i) => {
    const hero = sampleHeroes[(offset + i) % sampleHeroes.length]!
    return {
      id: hero.unit_id,
      name: hero.display_name,
      shortCode: hero.display_name.slice(0, 2),
      portraitUrl: hero.web_icon_url,
      remainingHp: i < survivors ? 1450 - i * 150 : null,
      startingHp: 2000
    }
  })
const zones = ['Trenches1', 'HQ', 'ComsStation', 'Trenches2']
export function sampleBattles(scene: string): RecentAttempt[] {
  if (scene === 'empty') return []
  return Array.from({ length: 12 }, (_, i) => {
    const ours = i % 3 !== 1
    const failed = i % 4 === 2 || i === 5 || i === 7
    const perfect = !failed && (i === 0 || i === 3 || i === 10 || i === 9)
    const index = String(i + 1).padStart(2, '0')
    const home = { name: 'Example ' + index, guildTag: 'Example Vanguard' }
    const rival = { name: 'Rival ' + index, guildTag: 'Cinder Wolves' }
    if (scene === 'long-name' && i === 0)
      home.name += ' with a very long continuous word AAAAAAAAAAAAAAAAAAAAAAAA'
    const old = scene === 'older' && i === 0
    const kills = failed ? i % 5 : 5
    return {
      id: 'attempt-' + i,
      attacker: ours ? home : rival,
      defender: ours ? rival : home,
      attackerUnits: old
        ? []
        : squad(i, perfect ? 5 : 3).map((hero) => ({
            ...hero,
            startingHp: undefined
          })),
      defenderUnits: old ? [] : squad(i + 1, 5 - kills),
      isGuildMember: ours,
      isFailed: old ? null : failed,
      isPerfect: old ? null : perfect,
      kills: old ? null : kills,
      buffLevel: old ? null : i % 3,
      score: old ? null : i === 0 ? 12830 : failed ? i * 25 : 450 + i * 5,
      zoneType: zones[i % 4]!,
      time: old
        ? ''
        : new Date(Date.now() - (80 * 60 + i) * 60_000).toISOString()
    }
  })
}

export function activityReads(test: string) {
  const scene = test.replace(/^activity-/, '')
  const all = sampleBattles(scene)
  let interrupted = false
  return (url: URL) => {
    const filter = url.searchParams.get('filter')
    const start = Number(url.searchParams.get('cursor') ?? 0)
    if (
      !interrupted &&
      (scene === 'retry' || (scene === 'partial' && start > 0))
    ) {
      interrupted = true
      return new Response(null, { status: 503 })
    }
    const rows = all.filter((row) => {
      switch (filter) {
        case 'guild':
          return row.isGuildMember
        case 'opponent':
          return !row.isGuildMember
        case 'perfect':
          return row.isGuildMember && row.isPerfect
        case 'failed':
          return row.isGuildMember && row.isFailed
        default:
          return true
      }
    })
    const end =
      filter === 'perfect' || filter === 'failed' ? rows.length : start + 4
    const nextCursor =
      scene === 'stalled' && start
        ? '4'
        : end < rows.length
          ? String(end)
          : undefined
    return Response.json({ attempts: rows.slice(start, end), nextCursor })
  }
}

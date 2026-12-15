import type { RaidReport } from './raid'
import { amount, duration, type Board } from './board'

interface TablePage {
  kind: 'standings'
  board: Board
  offset: number
  total: number
}

export type LoopPage = {
  kind: 'loops'
  board: Board
  raid: RaidReport
  indices: number[]
}
export type BossPage = {
  kind: 'bosses'
  board: Board
  raid: RaidReport
  index: number
  stages: RaidReport['stages']
}

export type OverallPage = {
  kind: 'overall'
  board: Board
  sets: RaidReport['sets']
}

export type RecapPage = TablePage | LoopPage | BossPage | OverallPage

// The overview shows the season's five highest boss sets, so the image
// follows the live loop as new sets arrive (L4–M3, then L5–M4, then M1–M5).
// Headline token totals still count every battle in the season.
export const OVERALL_SETS = 5
// Sets arrive highest first; drop any whose rarity is not on the ladder.
const ladderLevel = /^[CURELM]\d+$/

function seasonBossPages(board: Board, raid: RaidReport): OverallPage[] {
  const sets = raid.sets
    .filter((s) => ladderLevel.test(s.level))
    .slice(0, OVERALL_SETS)
  if (!sets.length) return []
  const shown = sets.reduce((n, s) => n + s.main + s.side, 0)
  const earlier = raid.tokens - shown
  const span =
    sets.length > 1 ? sets.at(-1)!.level + '–' + sets[0]!.level : sets[0]!.level
  const summary: Board = {
    ...board,
    title: 'Overall season',
    period: board.period.split(' · ')[0] + ' · ' + span,
    rows: [],
    stats: [
      { label: 'Tokens used', value: amount(raid.tokens) },
      { label: 'Boss tokens', value: amount(raid.tokens - raid.primes) },
      { label: 'Side tokens', value: amount(raid.primes) },
      { label: 'Battle damage', value: amount(raid.damage) }
    ],
    note:
      'Token totals count every battle this season, including sides and finishes. ' +
      (earlier
        ? amount(earlier) +
          ' tokens were on sets below ' +
          sets.at(-1)!.level +
          '. '
        : '') +
      'Median and best hits use main bosses only. No bombs.'
  }
  return [{ kind: 'overall', board: summary, sets }]
}

export function raidPages(
  board: Board,
  raid: RaidReport,
  view: 'loops' | 'bosses',
  loopNumber?: number
): RecapPage[] {
  if (view === 'bosses' && loopNumber == null)
    return seasonBossPages(board, raid)
  if (!raid.loops.length) return []
  const complete = raid.loops.filter((l) => l.complete)
  const times = complete.flatMap((l) => (l.minutes == null ? [] : [l.minutes]))
  const average = {
    label: 'Avg tokens',
    value: raid.average?.toFixed(1) ?? '—'
  }
  const avgTime = {
    label: 'Avg clear',
    value: duration(
      times.length ? times.reduce((a, b) => a + b, 0) / times.length : null
    )
  }
  const levels = raid.stages.map((s) => s.level)
  const span =
    levels.length > 1 ? levels[0] + '–' + levels[levels.length - 1] : levels[0]
  const period = board.period.split(' · ')[0] + ' · ' + span
  if (view === 'loops') {
    const summary = {
      ...board,
      period,
      title: 'Tokens by loop',
      rows: [],
      stats: [
        // Every battle this season, including first-pass sets outside the loop.
        { label: 'Tokens used', value: amount(raid.tokens) },
        { label: 'Loops cleared', value: amount(complete.length) },
        average,
        avgTime
      ],
      note: 'Tokens used counts every battle this season. Loop columns cover the repeated sets, including side bosses and finishing hits. + marks a partial loop. Only complete loops count toward averages.'
    }
    const count = Math.ceil(raid.loops.length / 8)
    const size = Math.ceil(raid.loops.length / count)
    const all = raid.loops.map((_, i) => i)
    return Array.from({ length: count }, (_, i) => ({
      kind: 'loops',
      board: summary,
      raid,
      indices: all.slice(size * i, size * (i + 1))
    }))
  }
  const index = raid.loops.findIndex((l) => l.number === loopNumber)
  const loop = raid.loops[index]
  if (!loop) return []
  const summary = {
    ...board,
    period: period + ' · ' + (loop.complete ? 'Complete' : 'Partial'),
    title: 'Loop ' + loop.number + ' bosses',
    rows: [],
    stats: [
      {
        label: 'Loop tokens',
        value: amount(loop.tokens) + (loop.complete ? '' : '+')
      },
      average,
      { label: 'Clear time', value: duration(loop.minutes) },
      avgTime
    ],
    note: 'Set tokens include side bosses. Median damage and squad use are for main boss hits. Benchmarks use completed loops.'
  }
  const stages = raid.stages.filter((s) => s.clears[index]).reverse()
  const count = Math.ceil(stages.length / 5)
  const size = Math.ceil(stages.length / count)
  return Array.from({ length: count }, (_, i) => ({
    kind: 'bosses',
    board: summary,
    raid,
    index,
    stages: stages.slice(size * i, size * (i + 1))
  }))
}

export function withNames(
  board: Board,
  hidden: boolean,
  labelFor: (name: string) => string = (name) => name
) {
  return {
    ...board,
    rows: board.rows.map((r, i) => ({
      ...r,
      name: hidden ? 'Member ' + (i + 1) : labelFor(r.name) || 'Unknown'
    }))
  }
}

// Balance pages so an oversized roster doesn't leave one member on their own.
export function pagesFor(board: Board): TablePage[] {
  const total = board.rows.length
  const count = Math.ceil(total / 36)
  const size = Math.ceil(total / count)
  return Array.from({ length: count }, (_, i) => ({
    kind: 'standings',
    board: { ...board, rows: board.rows.slice(i * size, (i + 1) * size) },
    offset: i * size,
    total
  }))
}

export { discordText } from './discord'

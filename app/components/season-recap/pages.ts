import type { RaidReport } from './raid'
import { amount, duration, percent, type Board } from './board'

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

export type RecapPage = TablePage | LoopPage | BossPage

export function featuredLoop(raid: RaidReport) {
  return (
    [...raid.loops].reverse().find((loop) => loop.complete) ??
    raid.loops[raid.loops.length - 1]
  )
}

export function raidPages(
  board: Board,
  raid: RaidReport,
  view: 'loops' | 'bosses',
  loopNumber?: number
): RecapPage[] {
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
        {
          label: 'Loop tokens',
          value: amount(raid.loops.reduce((n, l) => n + l.tokens, 0))
        },
        { label: 'Loops cleared', value: amount(complete.length) },
        average,
        avgTime
      ],
      note: 'Includes side bosses and finishing hits. + marks a partial loop. Only complete loops count toward averages.'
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
  const index = raid.loops.findIndex(
    (l) => l.number === (loopNumber ?? featuredLoop(raid)?.number)
  )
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
export function pagesFor(board: Board): RecapPage[] {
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

// The recipient controls the paste. Never make game labels into Discord markup.
function plain(label: string) {
  return (
    Array.from(
      label
        .replace(/[\p{Cc}\p{Cf}]/gu, ' ')
        .replace(/@/g, '＠')
        .replace(/[`*_~<>|\\[\]]/g, '')
        .replace(/\s+/g, ' ')
        .trim()
    )
      .slice(0, 100)
      .join('') || '—'
  )
}

function message(head: string[], lines: string[], tail: string[] = []) {
  const fit = [...lines]
  for (;;) {
    const remaining = lines.length - fit.length
    const result = [
      ...head,
      '```',
      ...fit,
      '```',
      ...tail,
      ...(remaining ? ['+' + remaining + ' more in the image'] : [])
    ].join('\n')
    if (result.length <= 2000) return result
    if (!fit.length) return head[0] ?? ''
    fit.pop()
  }
}

export function discordText(page: RecapPage) {
  const { board } = page
  const { guild, mode, period, title, stats, columns, benchmark, rows } = board
  const head = '**' + plain(guild) + ' · ' + mode + '**'
  if (page.kind === 'loops') {
    const { raid, indices } = page
    const header = indices.map((i) => '#' + raid.loops[i]!.number).join(' / ')
    return message(
      [
        head,
        plain(period),
        '**Tokens by set** · ' + header + ' · Avg',
        'Side bosses and finishes included. + marks partial loops, excluded from averages.'
      ],
      [
        ...raid.stages.map(
          (s) =>
            s.level +
            ' ' +
            plain(s.name) +
            '  ' +
            indices.map((i) => s.tokens[i] ?? '—').join(' / ') +
            ' · ' +
            (s.average?.toFixed(1) ?? '—')
        ),
        'Total  ' +
          indices
            .map(
              (i) =>
                raid.loops[i]!.tokens + (raid.loops[i]!.complete ? '' : '+')
            )
            .join(' / ') +
          ' · ' +
          (raid.average?.toFixed(1) ?? '—')
      ]
    )
  }
  if (page.kind === 'bosses') {
    const { raid, index, stages } = page
    const loop = raid.loops[index]!
    return message(
      [
        head,
        plain(period.split(' · ').slice(0, 2).join(' · ')),
        '**Loop ' +
          loop.number +
          ' · ' +
          (loop.complete ? 'Complete' : 'Partial') +
          '** · ' +
          loop.tokens +
          ' tokens · ' +
          duration(loop.minutes),
        'Set tokens vs complete loops · median boss hit · clear time'
      ],
      stages.map((s) => {
        const row = s.clears[index]!
        return (
          s.level +
          ' ' +
          plain(s.name) +
          '  ' +
          (row.main + row.side) +
          ' vs ' +
          (s.average?.toFixed(1) ?? '—') +
          '  ·  ' +
          (row.median == null ? '—' : amount(row.median)) +
          '  ·  ' +
          duration(row.minutes) +
          (row.sides.length
            ? '\n  ' +
              row.sides.map((s) => plain(s.name) + ' × ' + s.tokens).join(' · ')
            : '')
        )
      })
    )
  }
  const { offset, total } = page
  const intro = [
    head,
    '**' + title + '** · ' + plain(period),
    stats.map((s) => s.label + ' ' + s.value).join(' · '),
    board.note
  ]
  const tail =
    total > rows.length
      ? [`Members ${offset + 1}–${offset + rows.length} of ${total}`]
      : []
  // If a wide report won't fit, keep the scope and every member's result
  // before considering leaving anyone out of the text copy.
  function table(indices: number[]) {
    const cells = [
      ['#', 'Member', ...indices.map((i) => columns[i]!), benchmark],
      ...rows.map((row, i) => [
        String(offset + i + 1),
        plain(row.name),
        ...indices.map((j) => row.values[j]!),
        percent(row.relative)
      ])
    ]
    const widths = cells[0]!.map((_, i) =>
      Math.min(i === 1 ? 20 : 16, Math.max(...cells.map((r) => r[i]!.length)))
    )
    return cells.map((row) =>
      row
        .map((v, i) =>
          i === 1 ? v.padEnd(widths[i]!) : v.padStart(widths[i]!)
        )
        .join(' ')
    )
  }
  const full = table(columns.map((_, i) => i))
  if ([...intro, '```', ...full, '```', ...tail].join('\n').length <= 2000)
    return message(intro, full, tail)
  const main = columns.flatMap((column, i) =>
    [
      'Tokens',
      'Battles',
      'Used',
      'Score',
      'Damage',
      'Points',
      'Atk pts'
    ].includes(column)
      ? [i]
      : []
  )
  return message(intro, table(main), tail)
}

import { amount, duration, percent } from './board'
import type { RecapPage } from './pages'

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

export function discordText(page: RecapPage, emblem?: string) {
  const { board } = page
  const { guild, mode, period, title, stats, columns, benchmark, rows } = board
  const head =
    '**' +
    (emblem ? plain(emblem) + ' ' : '') +
    plain(guild) +
    ' · ' +
    mode +
    '**'
  if (page.kind === 'overall') {
    const intro = [
      head,
      '**Overall season** · ' + plain(period),
      stats.map((s) => s.label + ' ' + s.value).join(' · '),
      'Boss + side tokens · median / best main hit · set damage'
    ]
    const lines = page.sets.map(
      (s) =>
        s.level +
        ' ' +
        plain(s.name) +
        '  ' +
        s.main +
        '+' +
        s.side +
        '  ' +
        (s.median == null ? '—' : amount(s.median)) +
        ' / ' +
        (s.best == null ? '—' : amount(s.best)) +
        '  ' +
        amount(s.damage)
    )
    const detail = lines.map((line, i) => {
      const sides = page.sets[i]!.sides
      return sides.length
        ? line +
            '\n  ' +
            sides
              .map((side) => plain(side.name) + ' × ' + side.tokens)
              .join(' · ')
        : line
    })
    return message(
      intro,
      [...intro, ...detail].join('\n').length < 1980 ? detail : lines
    )
  }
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
    '**' + plain(title) + '** · ' + plain(period),
    stats.map((s) => s.label + ' ' + s.value).join(' · '),
    ...(board.focus?.sides.length
      ? [
          'Side tokens (separate) · ' +
            board.focus.sides
              .map((s) => plain(s.name) + ' × ' + s.tokens)
              .join(' · ')
        ]
      : []),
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

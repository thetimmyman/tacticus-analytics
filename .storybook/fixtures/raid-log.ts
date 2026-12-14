// An invented page of recent battles. This adapter supports only the reads
// used by the example log. No application client is created in Storybook.
const samples = Array.from({ length: 17 }, (_, index) => ({
  id: 'example-hit-' + index,
  Guild: 'EXAMPLE',
  Season: '112',
  displayName: [
    'Example Atlas',
    'Example Cedar',
    'Example Forge',
    'Example Finch'
  ][index % 4],
  Name: index < 11 ? 'Mortarion' : 'Magnus',
  damageDealt: index < 11 ? 280000 + index * 6800 : 348000 + index * 3100,
  damageType: 'Battle',
  tier: 1,
  set: index < 11 ? 1 : 0,
  rarity: 'Legendary',
  loopIndex: 3,
  completedOn: new Date(Date.UTC(2030, 1, 4, 12, 32 - index)).toISOString(),
  remainingHp: index === 11 ? 0 : 600000 + index * 275000,
  maxHp: 12000000,
  encounterId: 0
}))

export function raidLog(story: string) {
  let rows = story.endsWith('--empty') ? [] : samples
  const result = () => ({
    data: rows,
    count: rows.length,
    error: story.endsWith('--interrupted')
      ? { message: 'Example interrupted' }
      : null
  })
  const chain = {
    select: () => chain,
    eq(field: keyof (typeof samples)[number], value: unknown) {
      rows = rows.filter((row) => row[field] === value)
      return chain
    },
    in(field: keyof (typeof samples)[number], values: unknown[]) {
      rows = rows.filter((row) => values.includes(row[field]))
      return chain
    },
    or(query: string) {
      const needle = (query.split('%')[1] ?? '').toLowerCase()
      rows = rows.filter((row) =>
        (row.displayName + ' ' + row.Name).toLowerCase().includes(needle)
      )
      return chain
    },
    gte(_field: string, n: number) {
      rows = rows.filter((row) => row.damageDealt >= n)
      return chain
    },
    lt(_field: string, n: number) {
      rows = rows.filter((row) => row.damageDealt < n)
      return chain
    },
    order: () => chain,
    range: (first: number, last: number) => {
      const value = { ...result(), data: rows.slice(first, last + 1) }
      return Object.assign(Promise.resolve(value), {
        abortSignal: () => Promise.resolve(value)
      })
    },
    then(resolve: (value: ReturnType<typeof result>) => void) {
      resolve(result())
    }
  }
  return chain
}

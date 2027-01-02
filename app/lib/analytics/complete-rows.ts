interface Result<T> {
  data: T[] | null
  count: number | null
  error: unknown
}

// Reports must survive a server page smaller than the requested range.
// A changed count or overlapping keys means the snapshot is no longer stable.
export async function completeRows<T>(
  read: (from: number, to: number) => PromiseLike<Result<T>>,
  key: (row: T) => string | number
) {
  const rows: T[] = []
  const seen = new Set<string | number>()
  let total: number | undefined
  do {
    const { data, error, count } = await read(rows.length, rows.length + 999)
    if (error) throw error
    if (
      count == null ||
      !data ||
      (total !== undefined && total !== count) ||
      (count && !data.length) ||
      rows.length + data.length > count
    ) {
      throw new Error('Season log incomplete')
    }
    total = count
    for (const row of data) {
      const id = key(row)
      if (seen.has(id)) throw new Error('Season log changed')
      seen.add(id)
      rows.push(row)
    }
  } while (rows.length < total)
  return rows
}

/**
 * Every row, for a screen. Pages by id, so rows added or removed meanwhile
 * cannot fail the read; `completeRows` is for reports that need one snapshot.
 * `read` must filter on ids after the given one and order by id.
 */
export async function rowsById<T extends { id: string }>(
  read: (after: string | null) => PromiseLike<Omit<Result<T>, 'count'>>
) {
  const rows: T[] = []
  for (;;) {
    const { data, error } = await read(rows.at(-1)?.id ?? null)
    if (error) throw error
    if (!data?.length) return rows
    rows.push(...data)
  }
}

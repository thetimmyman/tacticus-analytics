// Scalar oracle for the generated bindings. Derive each column independently
// and retain fractions until the caller renders the roster totals.
export function referenceEconomy(input, regen, days, window, cap, daily) {
  const rows = []
  for (let i = 0; i < input.length; i += 3) {
    const used = Math.trunc(Math.max(0, input[i + 1]))
    const limit = used >= cap ? 0 : cap - used
    const supply = regen + Math.max(0, input[i])
    const pace = Math.max(0, input[i + 2]) / window
    const unused = pace >= daily ? 0 : (daily - pace) * days
    rows.push([
      used,
      supply > limit ? limit : supply,
      Math.min(limit, regen, unused)
    ])
  }
  const totals = [0, 1, 2].map((column) =>
    rows.reduce((n, row) => n + row[column], 0)
  )
  return Float64Array.from([
    ...totals,
    rows.filter((row) => row[2] >= 1).length,
    ...rows.flat()
  ])
}

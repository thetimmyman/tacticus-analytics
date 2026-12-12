/**
 * Read the season's numbering before filtering it. A filtered-out first lap
 * must not turn the second lap into the first. Some seasons advance by twos.
 */
export function lapNumbering(raw: readonly number[]) {
  const indices = [...new Set(raw.filter(Number.isFinite))].sort(
    (a, b) => a - b
  )
  const zeroBased = indices.includes(0)
  const skipping =
    indices.length >= 2 &&
    indices
      .slice(1)
      .every((loop, index) => loop === (indices[index] ?? Number.NaN) + 2)
  return (loop: number) =>
    skipping ? Math.floor(loop / 2) + 1 : zeroBased ? loop + 1 : loop
}

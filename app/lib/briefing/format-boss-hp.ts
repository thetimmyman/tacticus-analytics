/** Round for display only. A live target or an unmet stop must stay visible. */
export function formatBossHp(percentage: number, stop?: number | null): string {
  if (!Number.isFinite(percentage)) return '—'
  if (percentage <= 0) return '0%'
  if (percentage >= 100) return '100%'
  if (percentage < 1) return '<1%'
  if (percentage > 99) return '>99%'
  if (stop != null && percentage > stop && Math.round(percentage) <= stop)
    return '>' + stop + '%'
  return Math.round(percentage) + '%'
}

import { wilsonLower, type MetaInsightsSnapshot } from './meta-insights'

/**
 * Battles below which a matchup is shown but marked low sample. The snapshot
 * itself leaves out any pair with fewer than 60 battles, so a missing pair
 * means "too few to report", never a zero rate.
 */
export const LOW_SAMPLE_BATTLES = 100

export interface GridCell {
  attack: string
  defence: string
  /** Share of battles the attacking team type won. */
  rate: number
  battles: number
  /** Lower bound of the 95% Wilson interval: how sure the rate is. */
  lower: number
  lowSample: boolean
}

export interface GridAxis {
  type: string
  battles: number
  /** Clear rate for an attack type; hold rate for a defence type. */
  rate: number
}

export interface MatchupGrid {
  attacks: GridAxis[]
  defences: GridAxis[]
  /** Keyed by `cellKey`; pairs without data are absent. */
  cells: Map<string, GridCell>
  /** Clear rate over every battle in the grid; null when it holds none. */
  average: number | null
  battles: number
  /** Best attack into each defence, judged on the Wilson lower bound; low-sample cells never qualify. */
  bestAttack: Map<string, string>
}

export const cellKey = (attack: string, defence: string) =>
  `${attack}\u0000${defence}`

type Totals = Map<string, [wins: number, battles: number]>

function topAxis(totals: Totals, size: number, hold: boolean): GridAxis[] {
  return [...totals.entries()]
    .sort((a, b) => b[1][1] - a[1][1] || a[0].localeCompare(b[0]))
    .slice(0, Math.max(0, size))
    .map(([type, [wins, battles]]) => ({
      type,
      battles,
      rate: hold ? 1 - wins / battles : wins / battles
    }))
}

/**
 * The `size` most-fought attack types against the `size` most-fought defence
 * types. Every pair with battles stays in the grid; low-sample pairs are
 * flagged and excluded from `bestAttack`.
 */
export function matchupGrid(
  snapshot: MetaInsightsSnapshot,
  { size }: { size: number }
): MatchupGrid {
  const attackTotals: Totals = new Map()
  const defenceTotals: Totals = new Map()
  for (const [attack, row] of Object.entries(snapshot.matchups)) {
    for (const [defence, [wins, battles]] of Object.entries(row)) {
      if (battles <= 0) continue
      const a = attackTotals.get(attack) ?? [0, 0]
      attackTotals.set(attack, [a[0] + wins, a[1] + battles])
      const d = defenceTotals.get(defence) ?? [0, 0]
      defenceTotals.set(defence, [d[0] + wins, d[1] + battles])
    }
  }
  const attacks = topAxis(attackTotals, size, false)
  const defences = topAxis(defenceTotals, size, true)

  const cells = new Map<string, GridCell>()
  const bestAttack = new Map<string, string>()
  const bestLower = new Map<string, number>()
  let wins = 0
  let battles = 0
  for (const { type: attack } of attacks) {
    for (const { type: defence } of defences) {
      const count = snapshot.matchups[attack]?.[defence]
      if (!count || count[1] <= 0) continue
      const [w, n] = count
      wins += w
      battles += n
      const cell: GridCell = {
        attack,
        defence,
        rate: w / n,
        battles: n,
        lower: wilsonLower(w, n),
        lowSample: n < LOW_SAMPLE_BATTLES
      }
      cells.set(cellKey(attack, defence), cell)
      if (!cell.lowSample && cell.lower > (bestLower.get(defence) ?? -1)) {
        bestLower.set(defence, cell.lower)
        bestAttack.set(defence, attack)
      }
    }
  }
  return {
    attacks,
    defences,
    cells,
    average: battles ? wins / battles : null,
    battles,
    bestAttack
  }
}

export interface AttackRowEntry {
  defence: GridAxis
  cell: GridCell | null
}

/** One attack type's matchups across every defence column, for the phone list. */
export function attackRow(grid: MatchupGrid, attack: string): AttackRowEntry[] {
  if (!grid.attacks.some((a) => a.type === attack)) return []
  return grid.defences.map((defence) => ({
    defence,
    cell: grid.cells.get(cellKey(attack, defence.type)) ?? null
  }))
}

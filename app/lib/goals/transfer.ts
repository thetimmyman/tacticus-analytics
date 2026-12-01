import { MAX_GOALS, localDateKey, type Goal } from './model'
import { parseGoalArray } from './validate'

export const EXPORT_KIND = 'tacticus-analytics-goals'
export const EXPORT_VERSION = 1
/** Characters; a full list of 50 goals is far below this. */
export const MAX_IMPORT_CHARS = 200_000

export function exportGoalsJson(goals: readonly Goal[], now: Date): string {
  return JSON.stringify(
    {
      kind: EXPORT_KIND,
      version: EXPORT_VERSION,
      exportedAt: now.toISOString(),
      goals
    },
    null,
    2
  )
}

export function exportFileName(now: Date): string {
  return `tacticus-goals-${localDateKey(now)}.json`
}

export type ImportParse =
  { ok: true; goals: Goal[] } | { ok: false; message: string }

/** Strictly validates a goals export file; any unknown shape is rejected whole. */
export function parseGoalsImport(text: string): ImportParse {
  if (text.length > MAX_IMPORT_CHARS) {
    return {
      ok: false,
      message: 'This file is too large to be a goals export.'
    }
  }
  let parsed: unknown
  try {
    parsed = JSON.parse(text)
  } catch {
    return { ok: false, message: 'This file is not valid JSON.' }
  }
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    return { ok: false, message: 'This is not a goals export file.' }
  }
  const file = parsed as Record<string, unknown>
  const unexpected = Object.keys(file).find(
    (key) => !['kind', 'version', 'exportedAt', 'goals'].includes(key)
  )
  if (file.kind !== EXPORT_KIND || unexpected !== undefined) {
    return { ok: false, message: 'This is not a goals export file.' }
  }
  if (file.version !== EXPORT_VERSION) {
    return {
      ok: false,
      message: 'This export is from a different version and cannot be read.'
    }
  }
  return parseGoalArray(file.goals)
}

export type MergeResult =
  | { ok: true; goals: Goal[]; added: number; skipped: number }
  | { ok: false; message: string }

/**
 * Adds imported goals after the existing ones. A goal whose id is already in
 * the list is skipped, so importing the same file twice changes nothing.
 */
export function mergeImportedGoals(
  existing: readonly Goal[],
  imported: readonly Goal[]
): MergeResult {
  const known = new Set(existing.map((goal) => goal.id))
  const fresh = imported.filter((goal) => !known.has(goal.id))
  if (existing.length + fresh.length > MAX_GOALS) {
    return {
      ok: false,
      message: `Importing would take you past ${MAX_GOALS} goals. Delete some first.`
    }
  }
  return {
    ok: true,
    goals: [...existing, ...fresh],
    added: fresh.length,
    skipped: imported.length - fresh.length
  }
}

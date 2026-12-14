import { getBossDisplayName } from '@/app/lib/resolvers/boss-identity'

export interface Mapping {
  boss_type: string
  boss_name: string
  encounter_index: number
}

export type Preference = 'preferred' | 'neutral' | 'avoid'
export type Preferences = Record<string, string>
export interface Target {
  name: string
  key: string
  shared?: string[]
}

export interface Group {
  boss: string
  label: string
  main: Target[]
  primes: Target[]
}

export function readPreferences(raw: unknown): Preferences {
  if (raw === null) return {}
  const data = typeof raw === 'string' ? JSON.parse(raw) : raw
  if (
    !data ||
    typeof data !== 'object' ||
    Array.isArray(data) ||
    Object.values(data).some((choice) => typeof choice !== 'string')
  ) {
    throw new Error('Unrecognized preferences')
  }
  return data
}

export function changePreference(
  current: Preferences,
  key: string,
  next: Preference
) {
  if ((current[key] ?? 'neutral') === next) return current
  const updated = { ...current }
  if (next === 'neutral') delete updated[key]
  else updated[key] = next
  return updated
}

export function changedKeys(saved: Preferences, draft: Preferences) {
  const keys = new Set([...Object.keys(saved), ...Object.keys(draft)])
  return [...keys].filter((key) => saved[key] !== draft[key])
}

// Main choices have been saved by boss type, encounter name and, for older
// assignments, bare type. Keep the original keys for the whole edit session.
// A new preference uses the same type key as the member editor.
function mainTargets(boss: string, rows: Mapping[], saved: Preferences) {
  const primary = 'main_' + boss
  const keys = new Set([primary])
  for (const row of rows)
    if (row.encounter_index === 0) keys.add('main_' + row.boss_name)
  keys.add(boss)
  const label = getBossDisplayName(boss)
  const existing = [...keys].filter((key) => Object.hasOwn(saved, key))
  if (existing.length === 0) return [{ key: primary, name: label }]
  return existing.map((key) => {
    const kind =
      key === primary ? 'Player' : key === boss ? 'Assignment' : 'Encounter'
    return { key, name: existing.length === 1 ? label : label + ' · ' + kind }
  })
}

export function bossGroups(rows: Mapping[], saved: Preferences): Group[] {
  const bosses = new Map<string, Mapping[]>()
  const shared = new Map<string, Set<string>>()
  for (const row of rows) {
    const items = bosses.get(row.boss_type) ?? []
    items.push(row)
    bosses.set(row.boss_type, items)
    if (row.encounter_index > 0) {
      const owners = shared.get(row.boss_name) ?? new Set<string>()
      owners.add(row.boss_type)
      shared.set(row.boss_name, owners)
    }
  }
  return [...bosses]
    .map(([boss, encounters]) => {
      // A prime is stored by name, so all occurrences share the same choice.
      const primes = new Map<string, Target>()
      for (const row of encounters.sort(
        (a, b) => a.encounter_index - b.encounter_index
      )) {
        if (row.encounter_index <= 0) continue
        const name = row.boss_name
        const key = 'side_' + name
        const others = [...(shared.get(name) ?? [])]
          .filter((id) => id !== boss)
          .map((id) => getBossDisplayName(id))
        primes.set(key, { name, key, shared: others })
      }
      return {
        boss,
        label: getBossDisplayName(boss),
        main: mainTargets(boss, encounters, saved),
        primes: [...primes.values()]
      }
    })
    .sort((a, b) => a.label.localeCompare(b.label, 'en'))
}

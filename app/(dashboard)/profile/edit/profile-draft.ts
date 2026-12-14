export const teamSlots = [
  'primary_team',
  'secondary_team',
  'tertiary_team'
] as const
const fields = [
  'timezone',
  'theme_preference',
  'discord_username',
  'tacticus_share_url',
  ...teamSlots
] as const

export type Draft = Record<(typeof fields)[number], string>
type Changes = Partial<Record<keyof Draft, string | null>>

export function draftFrom(profile: Changes, theme: string): Draft {
  return {
    timezone: profile.timezone ?? '',
    discord_username: profile.discord_username ?? '',
    tacticus_share_url: profile.tacticus_share_url ?? '',
    theme_preference: theme,
    primary_team: profile.primary_team ?? '',
    secondary_team: profile.secondary_team ?? '',
    tertiary_team: profile.tertiary_team ?? ''
  }
}

// Unrelated saves must preserve legacy values, even if the corresponding
// choice is absent from today's lists. Empty optional edits explicitly clear.
export function patchFor(
  saved: Draft,
  draft: Draft,
  controlled: boolean
): Changes {
  const patch: Changes = {}
  for (const key of fields) {
    if (key === 'discord_username' && controlled) continue
    const value =
      key === 'discord_username' || key === 'tacticus_share_url'
        ? draft[key].trim()
        : draft[key]
    if (draft[key] !== saved[key] && value !== saved[key])
      patch[key] = value || null
  }
  return patch
}

export function teamMove(
  draft: Draft,
  index: number,
  direction: -1 | 1
): Draft {
  const from = teamSlots[index]
  const to = teamSlots[index + direction]
  if (!from || !to) return draft
  return { ...draft, [from]: draft[to], [to]: draft[from] }
}

export function confirmedSave(rows: readonly Changes[] | null, patch: Changes) {
  const row = rows?.[0]
  return (
    rows?.length === 1 &&
    !!row &&
    fields.every((key) => !(key in patch) || row[key] === patch[key])
  )
}

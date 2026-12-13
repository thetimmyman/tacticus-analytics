import type { WarLineup } from '@/app/(dashboard)/wars/_hooks/useWarLineups'
const examples = [
  ['Bellator', 'ultraInceptorSgt', 'Ultramarines', 'Imperial'],
  ['Calgar', 'ultraCalgar', 'Ultramarines', 'Imperial'],
  ['Ragnar', 'spaceBlackmane', 'Space Wolves', 'Imperial'],
  ['Aethana', 'eldarAutarch', 'Aeldari', 'Xenos'],
  ['Revas', 'tauCrisis', 'T’au Empire', 'Xenos'],
  ['Eldryon', 'eldarFarseer', 'Aeldari', 'Xenos'],
  ['Maugan Ra', 'eldarMauganRa', 'Aeldari', 'Xenos'],
  ['Jain Zar', 'eldarJainZar', 'Aeldari', 'Xenos'],
  ['Gibbascrapz', 'orksBigMek', 'Orks', 'Xenos'],
  ['Snotflogga', 'orksRuntherd', 'Orks', 'Xenos'],
  ['Imospekh', 'necroDestroyer', 'Necrons', 'Xenos'],
  ['Tigurius', 'ultraTigurius', 'Ultramarines', 'Imperial']
] as const
export const personalCatalog = [
  ...examples.map(([display_name, unit_id]) => ({
    display_name,
    unit_id,
    category: 'Hero'
  })),
  { display_name: 'Forgefiend', unit_id: 'blackForgefiend', category: 'MOW' },
  { display_name: 'Biovore', unit_id: 'tyranBiovore', category: 'MOW' },
  ...Array.from({ length: 65 }, (_, i) => ({
    unit_id: 'example-guest-' + i,
    display_name: 'Example guest ' + (i + 1),
    category: 'Hero'
  }))
].map((row, i) => ({
  ...row,
  id: i,
  web_icon_url: null,
  game_id: i === 0 ? 'example-bellator' : 'example-engine-' + i
}))
export function personalRoster(scene: string) {
  if (scene === 'roster-error')
    return Response.json(
      { error: 'Example API key unavailable' },
      { status: 400 }
    )
  return Response.json({
    units:
      scene === 'no-roster'
        ? []
        : examples.map(([name, engineId, faction, grandAlliance], i) => ({
            name,
            id: i === 0 ? 'example-bellator' : engineId,
            engineId,
            faction,
            grandAlliance,
            rank: 20 - i,
            progressionIndex: 17 - i,
            active: 50 - i,
            passive: 45 - i,
            xpLevel: 51 - i
          }))
  })
}
let records: WarLineup[] = []
let interrupted = false
let count = 0
export function resetPersonalTeams(scene: string) {
  interrupted = false
  count = 0
  const fixture = (side: WarLineup['lineup_type'], n: number): WarLineup => {
    const defense = side === 'defensive'
    const heroes = Array.from(
      { length: n === 3 ? 3 : 5 },
      (_, i) =>
        examples[
          (i + (n - 1) * 4 + (defense ? 0 : 3)) % examples.length
        ]![1] as string
    )
    if (scene === 'old-hero' && n === 1) heroes[0] = 'Archived example'
    const name = defense
      ? ['Frontline watch', 'HQ reserves', 'Second line'][n - 1]
      : ['First wave', 'Flank support'][n - 1]
    return {
      id: 'sample-' + side + n,
      guild_code: 'EXAMPLE',
      user_id:
        scene === 'member' ? 'example-member-user' : 'example-officer-user',
      lineup_type: side,
      slot_number: n,
      lineup_name:
        scene === 'old-hero' && n === 1
          ? 'Formation ' + 'W'.repeat(54)
          : name || 'Formation ' + n,
      heroes,
      notes: n === 1 ? 'Keep the team together on the outer edge.' : null,
      machine_of_war:
        n % 3 === 0 ? null : n % 2 === 1 ? 'blackForgefiend' : 'tyranBiovore',
      created_at: null,
      updated_at: '2026-09-01T10:00:00Z'
    }
  }
  records =
    scene === 'empty-teams'
      ? []
      : [
          ...Array.from({ length: scene === 'full-teams' ? 5 : 3 }, (_, i) =>
            fixture('defensive', i + 1)
          ),
          ...Array.from({ length: scene === 'full-teams' ? 10 : 2 }, (_, i) =>
            fixture('offensive', i + 1)
          )
        ]
}
export function personalTeamTable(scene: string, table: string) {
  if (table === 'hero_mappings')
    return {
      select: () => ({
        order: async () => ({ data: personalCatalog, error: null })
      })
    }
  if (table !== 'war_player_lineups') return
  const filters = new Map<string, unknown>()
  const match = (row: WarLineup) =>
    [...filters].every(([key, v]) => row[key as keyof WarLineup] === v)
  let mode: 'read' | 'update' | 'insert' | 'delete' = 'read'
  let patch: Partial<WarLineup> = {}
  const result = async () => {
    if (scene === 'team-pending') return new Promise<never>(() => {})
    if (
      !interrupted &&
      ((scene === 'team-error' && mode === 'read') ||
        (scene === 'team-save-error' && mode === 'update') ||
        (scene === 'delete-error' && mode === 'delete'))
    ) {
      interrupted = true
      return { data: null, error: new Error('Example interrupted') }
    }
    if (mode === 'read') return { data: records.filter(match), error: null }
    if (scene === 'team-conflict' && !interrupted) {
      records = records.map((r) =>
        match(r)
          ? {
              ...r,
              lineup_name: 'Updated elsewhere',
              updated_at: '2026-09-02T10:00:00Z'
            }
          : r
      )
      interrupted = true
    }
    const current = records.find(match)
    if (mode === 'insert') {
      if (
        records.some(
          (r) =>
            r.lineup_type === patch.lineup_type &&
            r.slot_number === patch.slot_number
        )
      )
        return { data: null, error: { code: '23505' } }
      const created = {
        ...patch,
        id: 'new-' + ++count,
        created_at: null,
        updated_at: new Date().toISOString()
      } as WarLineup
      records = [...records, created]
      return { data: created, error: null }
    }
    if (!current) return { data: null, error: null }
    const edited = { ...current, ...patch }
    records =
      mode === 'delete'
        ? records.filter((r) => r !== current)
        : records.map((r) => (r === current ? edited : r))
    return { data: edited, error: null }
  }
  const chain = {
    select: () => chain,
    eq: (key: string, value: unknown) => {
      filters.set(key, value)
      return chain
    },
    is: (key: string, value: unknown) => {
      filters.set(key, value)
      return chain
    },
    delete: () => {
      mode = 'delete'
      return chain
    },
    insert: (values: Partial<WarLineup>) => {
      patch = values
      mode = 'insert'
      return chain
    },
    update: (values: Partial<WarLineup>) => {
      patch = values
      mode = 'update'
      return chain
    },
    order: result,
    maybeSingle: result
  }
  return chain
}

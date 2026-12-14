import { getGuildTheme } from '@/app/lib/theme-system'

// Collections are presentation metadata only. New or unclassified themes
// must remain selectable even before they have a collection of their own.
const factions: Record<string, string[]> = {
  Chaos: [
    'IW',
    'AL',
    'IH',
    'HL',
    'TS',
    'CHAOS_DAEMONS',
    'DG',
    'EC',
    'KHORNE',
    'LEGION_DAMNED',
    'NL',
    'NURGLE',
    'RENEGADES',
    'SLAANESH',
    'TZEENTCH',
    'WB',
    'WE'
  ],
  Imperium: [
    'CADIA',
    'CATACHAN',
    'CUSTODES',
    'DAEMON_HUNTERS',
    'INQUISITION',
    'KNIGHTS',
    'MECHANICUS',
    'NAVY',
    'SISTERS',
    'STEEL_LEGION',
    'TITANS',
    'VALHALLAN'
  ],
  Astartes: [
    'DA',
    'RG',
    'BA',
    'BT',
    'CF',
    'DEATHWATCH',
    'GREY_KNIGHTS',
    'IF',
    'IH_LOYALIST',
    'LAMENTERS',
    'SA',
    'SW',
    'UM',
    'WS'
  ],
  Xenos: [
    'CRAFTWORLD_BIEL_TAN',
    'CRAFTWORLD_SAIM_HANN',
    'CRAFTWORLD_ULTHWE',
    'DELDAR',
    'ELDAR',
    'GENESTEALER',
    'HARLEQUINS',
    'NECRONS',
    'ORKS',
    'TAU',
    'TYRANIDS',
    'VOTANN'
  ]
}
export const collections = [
  'Essentials',
  'Special',
  ...Object.keys(factions),
  'More themes'
]

interface Choice {
  code: string
  name: string
  category: string
}
function collection(choice: Choice) {
  if (choice.category === 'basic' || choice.code === 'guild')
    return 'Essentials'
  if (choice.category === 'special') return 'Special'
  return (
    Object.keys(factions).find((key) => factions[key]?.includes(choice.code)) ??
    'More themes'
  )
}

export function themeLibrary(
  available: readonly Choice[],
  defaultCode: string
) {
  return available
    .map((choice) => {
      const group = collection(choice)
      const palette = getGuildTheme(
        choice.code === 'guild' ? defaultCode : choice.code
      )
      const name = choice.code === 'guild' ? 'Guild default' : choice.name
      return { ...choice, name, group, palette }
    })
    .sort(
      (left, right) =>
        collections.indexOf(left.group) - collections.indexOf(right.group) ||
        (left.code === 'guild'
          ? -1
          : right.code === 'guild'
            ? 1
            : left.name.localeCompare(right.name, 'en'))
    )
}
export type ThemeEntry = ReturnType<typeof themeLibrary>[number]

export function filterThemes(
  themes: ThemeEntry[],
  group: string,
  query: string
) {
  const terms = query.trim().toLowerCase().split(/\s+/)
  return themes.filter((item) => {
    if (group !== 'all' && item.group !== group) return false
    const words = [
      item.name,
      item.group,
      item.palette.name,
      item.palette.motto,
      item.code
    ]
      .join(' ')
      .toLowerCase()
    return terms.every((term) => words.includes(term))
  })
}

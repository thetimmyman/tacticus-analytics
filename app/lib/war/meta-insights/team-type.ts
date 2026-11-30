/**
 * Guild-war team types. The War Room's meta counts are built in the database by
 * public.war_meta_team_type(), which applies these same rules; keep the two in
 * step (the cases in meta-insights.test.ts mirror the database test).
 */
export type TeamType =
  | 'CRIMJ'
  | 'Psy bomb'
  | 'Death Guard'
  | 'GSC'
  | 'Terminators'
  | 'Psykers'
  | 'Blood Angels'
  | 'Tyranids'
  | 'Orks'
  | 'Mech'
  | 'Titus wall'
  | 'Dark Angels'
  | 'Custodes'
  | 'Kharn / Howl'
  | "T'au"
  | 'Imperial summons'

const TERMINATORS = new Set([
  'astarLysander',
  'bloodTerminator',
  'darkaTerminator',
  'spaceRockfist',
  'worldTerminator',
  'blackTerminator'
])
const CRIMJ = new Set([
  'adeptCelestine',
  'tauCrisis',
  'genesPrimus',
  'bloodMephiston',
  'genesKelermorph'
])
const PSYKERS = new Set([
  'thousInfernalMaster',
  'blackPossession',
  'thousAhriman',
  'thousTzaangor'
])
const MELEE = new Set([
  'orksWarboss',
  'worldKharn',
  'spaceBlackmane',
  'custoBladeChampion',
  'custoTrajann',
  'custoVexilusPraetor',
  'bloodDante',
  'tauAunShi'
])
const MECH = new Set([
  'admecMarshall',
  'admecManipulus',
  'admecRuststalker',
  'necroSpyder',
  'admecDominus',
  'necroOverlord',
  'necroChronomancer'
])

/** Classify a line-up by its hero unit IDs (MoW excluded). Unknown mixes return null. */
export function classifyTeamType(unitIds: readonly string[]): TeamType | null {
  const s = new Set(unitIds)
  const has = (...ids: string[]) => ids.every((id) => s.has(id))
  const overlap = (set: Set<string>) =>
    [...s].filter((id) => set.has(id)).length
  const faction = (prefix: string) =>
    [...s].filter((id) => id.startsWith(prefix)).length
  const deathGuard = has('deathBlightlord', 'deathRotbone')

  if (s.has('templNpc1Initiate')) return null
  if (overlap(CRIMJ) >= 4) return 'CRIMJ'
  if (
    !deathGuard &&
    (has('deathTyphus', 'thousTerminator') ||
      has('deathTyphus', 'spaceStormcaller'))
  )
    return 'Psy bomb'
  if (deathGuard) return 'Death Guard'
  if (faction('genes') >= 3) return 'GSC'
  if (overlap(TERMINATORS) >= 3) return 'Terminators'
  if (overlap(PSYKERS) >= 2) return 'Psykers'
  if (faction('blood') >= 3) return 'Blood Angels'
  if (faction('tyran') >= 3) return 'Tyranids'
  if (faction('orks') >= 3) return 'Orks'
  if (overlap(MECH) >= 2) return 'Mech'
  if (s.has('ultraTitus') && (s.has('ultraApothecary') || s.has('ultraCalgar')))
    return 'Titus wall'
  if (faction('darka') >= 2 || has('astraDreir', 'darkaTerminator'))
    return 'Dark Angels'
  if (faction('custo') >= 2) return 'Custodes'
  if (overlap(MELEE) >= 2) return 'Kharn / Howl'
  if (has('tauCrisis', 'ultraCalgar') || faction('tau') >= 3) return "T'au"
  if (s.has('adeptHospitaller') || faction('astra') >= 2)
    return 'Imperial summons'
  if (overlap(CRIMJ) >= 3) return 'CRIMJ'
  return null
}

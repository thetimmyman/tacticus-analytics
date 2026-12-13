import {
  normalizeRarity,
  RARITY_HIERARCHY,
  type Rarity
} from '@tacticus/app-core/rarity-utils'
import {
  getBossDisplayName,
  stripNonAlnumLower
} from '@/app/lib/resolvers/boss-identity'
import {
  levelCodeFrom,
  ladderOrdinal,
  toLoopObservations,
  resolveLoopRestartOrdinal,
  isBelowLoopWindow
} from '@/app/lib/boss-assignments/loop-window'

export interface StageHit {
  rarity: string | null
  set: number | null
  loopIndex: number | null
  type: string | null
  Name: string | null
  encounterId: number | null
}

export interface BossStage {
  code: string
  seasonLoops: number[]
  stageLoops: number[]
  name: string
  slug: string
  rarity: Rarity
  main: number
  primes: number
  earlier: boolean
  aliases: string[]
  primeAliases: string[]
}

function aliases(values: Set<string>) {
  return [
    ...new Set(
      [...values]
        .flatMap((value) => [
          stripNonAlnumLower(value),
          stripNonAlnumLower(getBossDisplayName(value))
        ])
        .filter(Boolean)
    )
  ]
}

export function stageCatalogue(records: StageHit[]): BossStage[] {
  const seasonLoops = [
    ...new Set(
      records.flatMap((hit) => (hit.loopIndex == null ? [] : [hit.loopIndex]))
    )
  ]
  const restart = resolveLoopRestartOrdinal(toLoopObservations(records))
  const groups = new Map<string, { rarity: Rarity; rows: StageHit[] }>()
  for (const row of records) {
    const rarity = normalizeRarity(row.rarity)
    const code = levelCodeFrom(rarity, row.set)
    if (!rarity || !code) continue
    const group = groups.get(code) ?? { rarity, rows: [] as StageHit[] }
    group.rows.push(row)
    groups.set(code, group)
  }
  return [...groups]
    .map(([code, { rarity, rows }]) => {
      const names = new Set<string>(),
        primes = new Set<string>()
      let slug = '',
        main = 0
      for (const row of rows) {
        // On a prime hit, type still identifies the main boss. Name is the
        // prime and can be the incoming target of a report link.
        if (row.type) names.add(row.type)
        if (!row.encounterId) {
          main++
          if (row.Name) names.add(row.Name)
          if (row.type || row.Name) slug = row.type || row.Name || ''
        } else if (row.Name) primes.add(row.Name)
      }
      slug ||= names.values().next().value ?? ''
      return {
        code,
        seasonLoops,
        stageLoops: [...new Set(rows.map((item) => item.loopIndex ?? 0))].sort(
          (a, b) => a - b
        ),
        rarity,
        slug,
        name: slug ? getBossDisplayName(slug) : 'Boss ' + code,
        main,
        primes: rows.length - main,
        earlier: isBelowLoopWindow(code, restart),
        aliases: aliases(names),
        // Prime names are already the encounter labels. The main resolver
        // collapses variants and would map some of these onto the main boss.
        primeAliases: [...primes].map(stripNonAlnumLower).filter(Boolean)
      }
    })
    .sort((a, b) => (ladderOrdinal(b.code) ?? 0) - (ladderOrdinal(a.code) ?? 0))
}

const reports = [
  'players',
  'targets',
  'trends',
  'primes',
  'battles',
  'guide'
] as const
export type Report = (typeof reports)[number]

const ordered = (items: readonly Rarity[]) =>
  RARITY_HIERARCHY.filter((item) => items.includes(item))

function pickDefault(levels: BossStage[]) {
  return levels.find((stage) => stage.code === 'L1') ?? levels[0]
}

export function stageSelection(stages: BossStage[], search: string) {
  const params = new URLSearchParams(search)
  const level = params.get('level')?.trim().toUpperCase()
  const boss = level ? '' : params.get('boss')?.trim()
  const key = stripNonAlnumLower(boss)
  const main = key ? stages.filter((stage) => stage.aliases.includes(key)) : []
  const prime = !!key && !main.length
  const matches = level
    ? stages.filter((stage) => stage.code === level)
    : prime
      ? stages.filter((stage) => stage.primeAliases.includes(key))
      : main
  const target = matches.length === 1 ? matches[0] : undefined
  const singlePass = stages
    .filter((stage) => stage.earlier)
    .map((stage) => stage.code)
  const requested = ordered(
    (params.get('rarity') ?? params.get('rarities') ?? '')
      .split(',')
      .map(normalizeRarity)
      .filter((item): item is Rarity => !!item)
  )
  const needsEarlier = requested.some(
    (rarity) =>
      stages.some((stage) => stage.rarity === rarity) &&
      !stages.some((stage) => stage.rarity === rarity && !stage.earlier)
  )
  const include =
    singlePass.length > 0 &&
    (params.get('singlePass') === '1' ||
      needsEarlier ||
      matches.some((stage) => stage.earlier))
  const scope = stages.filter((stage) => include || !stage.earlier)
  const available = ordered(scope.map((stage) => stage.rarity))
  const defaults = available.slice(0, 2)
  const allowed = requested.filter((item) => available.includes(item))
  const selected = ordered([
    ...(allowed.length ? allowed : defaults),
    ...matches.map((stage) => stage.rarity)
  ])
  const levels = scope.filter((stage) => selected.includes(stage.rarity))
  const active = level || boss ? target : pickDefault(levels)
  const primeName =
    params.get('prime')?.trim() || (prime && matches.length ? boss : '') || ''
  const report =
    reports.find((value) => value === params.get('report')) ??
    (prime && matches.length ? 'primes' : 'players')
  const lap = params.get('lap') ?? ''
  const logLap =
    report === 'battles' &&
    /^[1-9]\d*$/.test(lap) &&
    Number.isSafeInteger(Number(lap))
      ? Number(lap)
      : null
  return {
    logLap,
    available,
    defaults,
    selected,
    levels,
    singlePass,
    include,
    active,
    matches,
    primeName,
    report,
    stages
  }
}

export type StageSelection = ReturnType<typeof stageSelection>

export type StageChange =
  | { code: string }
  | { include: boolean }
  | { rarities: Rarity[] }
  | { report: Report; prime?: string; lap?: number | null }
  | { prime: string }
  | { reset: true }

// Write the stage and its filters in one navigation. The back button can
// then restore a first-pass stage without an effect correcting the URL.
export function stageQuery(
  search: string,
  state: StageSelection,
  change: StageChange
) {
  const params = new URLSearchParams(search)
  const reset = 'reset' in change
  const include =
    !reset && ('include' in change ? change.include : state.include)
  const scope = state.stages.filter((stage) => include || !stage.earlier)
  const available = ordered(scope.map((stage) => stage.rarity))
  const desired = reset
    ? []
    : 'rarities' in change
      ? change.rarities
      : 'include' in change && include
        ? available
        : state.selected
  const retained = available.filter((rarity) => desired.includes(rarity))
  const selected = retained.length ? retained : available.slice(0, 2)
  const levels = scope.filter((stage) => selected.includes(stage.rarity))
  const requested =
    'code' in change ? change.code : reset ? undefined : state.active?.code
  const sameRarity = levels.filter(
    (stage) => stage.rarity === state.active?.rarity
  )
  const active =
    levels.find((stage) => stage.code === requested) ??
    ((!reset && pickDefault(sameRarity)) || pickDefault(levels))
  params.delete('boss')
  params.delete('rarities')
  if (active) params.set('level', active.code)
  else params.delete('level')
  if (include) params.set('singlePass', '1')
  else params.delete('singlePass')
  if (selected.length && !reset) params.set('rarity', selected.join(','))
  else params.delete('rarity')
  const prime = 'prime' in change ? change.prime : state.primeName
  if (
    !reset &&
    prime &&
    ('prime' in change ||
      active === state.active ||
      active?.primeAliases.includes(stripNonAlnumLower(prime)))
  )
    params.set('prime', prime)
  else params.delete('prime')
  const report = 'report' in change ? change.report : state.report
  const lap = 'lap' in change ? change.lap : state.logLap
  if (!reset && report === 'battles' && active === state.active && lap)
    params.set('lap', String(lap))
  else params.delete('lap')
  if (report === 'players') params.delete('report')
  else params.set('report', report)
  return params.toString()
}

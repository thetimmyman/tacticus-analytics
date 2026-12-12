import type { BossStageEntry } from '@/app/lib/boss-assignments/season-sequence'
import type { PlanFromNowSnapshot } from '@/app/lib/boss-assignments/season-planner/snapshot-types'
import type { PlannedSession } from '@/app/lib/boss-assignments/season-planner/planner-engine'
import type {
  GeneratedSeasonPlanPayload,
  RosterStrategyPayload,
  StrategyPlanSummary,
  StrategyPlanDelta,
  StrategyRequestBody
} from '@/app/(dashboard)/boss-assignments/season-planner/planner-types'

const atHour = (hour: number) =>
  new Date(Date.UTC(2026, 6, 3) + hour * 3600000).toISOString()
const roster = [
  'Example Atlas',
  'Example Cedar',
  'Example North',
  'Example Vanguard with a long display name',
  'Example Vale',
  'Example Finn',
  'Example Spring',
  'Example Delta',
  'Example Dawn',
  'Example Gale'
].map((display_name, index) => ({
  display_name,
  player_id: 'example-member-' + index
}))
const bossNames = [
  'Hive Tyrant',
  'Mortarion',
  'Ghazghkull Thraka',
  'Szarekh',
  'Magnus the Red',
  'Avatar of Khaine',
  'Riptide'
]
export const rotations = [
  { index: 1, id: 'example-first', canonicals: bossNames.slice(0, 4) },
  { index: 2, id: 'example-second', canonicals: bossNames.slice(3) }
]
export const seasonConfigs = [
  { seasonNumber: 112, configId: 'example-first' },
  { seasonNumber: 111, configId: 'example-second' }
]
const bossAt = (index: number) => bossNames[index % bossNames.length]!
const stageAt = (index: number) => 'L' + ((index % 5) + 1)
function encounter(encounterId: 0 | 1 | 2, stage = 0) {
  const bossName =
    encounterId === 0
      ? bossAt(stage)
      : encounterId === 1
        ? 'Anuphet'
        : 'Imospekh'
  const maxHp = encounterId === 0 ? 3200000 : 650000
  return {
    encounterId,
    bossName,
    maxHp,
    remainingHp: encounterId === 0 ? (stage === 0 ? 1865000 : 3200000) : 0,
    stageCode: stageAt(stage),
    loopIndex: Math.floor(stage / 5),
    targetUid: 'example-target-' + encounterId,
    targetLabel: bossName,
    seededFromMax: false,
    confidence: 'high' as const
  }
}
function sampleSnapshot(
  season: string,
  config: string,
  when: string
): PlanFromNowSnapshot {
  return {
    snapshotAt: when,
    guildCode: 'EXAMPLE',
    season,
    seasonId: config,
    stageCode: 'L1',
    loopIndex: 0,
    advancedStage: false,
    encounters: {
      main: encounter(0),
      prime1: encounter(1),
      prime2: encounter(2)
    },
    warnings: []
  }
}
function sampleStages(): BossStageEntry[] {
  return Array.from({ length: 14 }, (_, index) => {
    const main = encounter(0, index)
    const estimate = [5, 8, 9, 7, 10][index % 5]!
    const budget = index === 1 || index === 3 ? estimate - 2 : estimate
    return {
      stageCode: main.stageCode,
      loopIndex: main.loopIndex,
      encounters: {
        main: {
          ...main,
          bossType: main.bossName,
          budgetTokens: budget,
          budgetSource:
            estimate === budget ? 'model_estimate' : 'officer_target',
          modelEstimateTokens: estimate
        },
        prime1: null,
        prime2: null
      },
      estimatedTokensNeeded: estimate,
      budgetTokensNeeded: budget,
      budgetVarianceTokens: estimate - budget,
      difficulty: estimate < 7 ? 'easy' : estimate < 9 ? 'medium' : 'hard',
      isCurrentStage: index === 0
    }
  })
}

export function examplePlan(
  season = '112',
  config = 'example-first',
  empty = false,
  when = atHour(0)
): GeneratedSeasonPlanPayload {
  const sessions: PlannedSession[] = Array.from(
    { length: empty ? 0 : 40 },
    (_, i) => {
      const member = roster[i % roster.length]!
      const hour = i * 3 + 1 + (i < 16 ? 0 : i < 23 ? 6 : i < 31 ? 18 : 30)
      const at = atHour(hour)
      const stage = Math.floor(i / 4)
      const damage = stage === 0 ? 233125 : 400000
      const actions = [0, 1].map((j) => ({
        type: 'token_attack' as const,
        at: atHour(hour + j / 60),
        playerId: member.player_id,
        stageCode: stageAt(stage),
        loopIndex: Math.floor(stage / 5),
        encounterId: 0 as const,
        bossName: bossAt(stage),
        expectedDamage: damage,
        appliedDamage: damage,
        overkillDamage: 0
      }))
      const held = i % 5 === 0 ? 1 : 0
      return {
        at,
        playerId: member.player_id,
        playerDisplayName: member.display_name,
        tokensAvailable: 2 + held,
        tokensSpent: 2,
        tokensHeld: held,
        actions
      }
    }
  )
  const end = empty ? 0 : 10
  return {
    season,
    season_id: config,
    season_start_at: atHour(-48),
    season_end_at: atHour(240),
    snapshot_at: when,
    time_zone: 'UTC',
    lookback_days: 30,
    sessions_per_day: 1,
    snapshot: sampleSnapshot(season, config, when),
    plan: {
      sessions,
      finalRaidState: {
        stageCode: stageAt(end),
        loopIndex: end / 5,
        encounters: {
          0: encounter(0, end),
          1: encounter(1, end),
          2: encounter(2, end)
        }
      },
      metrics: {
        tokensSpent: sessions.length * 2,
        overkillDamage: 0,
        bossesDefeated: end,
        loopAdvances: end / 5,
        wastedTokens: empty ? 0 : 3,
        wastedTicks: empty ? 0 : 3
      },
      warnings: empty ? ['No sessions in this window.'] : []
    },
    remainingBossSequence: empty ? [] : sampleStages(),
    tokens_remaining_spendable: empty ? 0 : 83
  }
}

function summary(guildCode: string, change = 0): StrategyPlanSummary {
  return {
    guildCode,
    memberCount: 10,
    tokensSpent: 80,
    tokensHeld: 8,
    wastedTokens: 3,
    bossesDefeated: 10 + (change > 0 ? 1 : 0),
    loopAdvances: 2,
    appliedDamage: 30665000 + change,
    expectedDamage: 30665000 + change,
    overkillDamage: 0,
    tokenEfficiency: Math.round((30665000 + change) / 80),
    finalStageCode: change > 0 ? 'L2' : 'L1',
    finalLoopIndex: 2,
    tokensRemainingSpendable: 83
  }
}
function difference(change: number, tokens = 80): StrategyPlanDelta {
  return {
    tokensSpent: 0,
    wastedTokens: 0,
    bossesDefeated: change > 0 ? 1 : 0,
    loopAdvances: 0,
    appliedDamage: change,
    expectedDamage: change,
    overkillDamage: 0,
    tokenEfficiency: Math.round(change / tokens),
    score:
      (change > 0 ? 1000 : 0) +
      Math.round(change / tokens) / 10000 +
      change / 5000000
  }
}
export function exampleStrategy(
  options: StrategyRequestBody,
  single = false
): RosterStrategyPayload {
  const primary = 'EXAMPLE'
  const second = 'EXAMPLE-B'
  const members = roster.map((m) => ({
    playerId: m.player_id,
    displayName: m.display_name,
    guildCode: primary,
    role: 'member'
  }))
  const others = ['Example Arrow', 'Example River', 'Example Violet'].map(
    (displayName, i) => ({
      playerId: 'other-example-' + i,
      displayName,
      guildCode: second,
      role: 'member'
    })
  )
  const outgoing =
    members.find((m) => m.playerId === options.swap?.outgoing_player_id) ??
    members[0]!
  const incoming =
    others.find((m) => m.playerId === options.swap?.incoming_player_id) ??
    others[0]!
  const seasons = Array.from({ length: options.season_count }, (_, index) => ({
    season: String(Number(options.season ?? 112) + index),
    configId: 'example-first',
    label: 'Rotation ' + (index + 1)
  }))
  function projection(guildCode: string, change = 0) {
    const aggregate = summary(guildCode, change)
    return {
      guildCode,
      aggregate,
      seasons: seasons.map((s) => ({
        season: s.season,
        seasonId: s.configId,
        summary: aggregate
      }))
    }
  }
  return {
    clusterCode: single ? null : 'EXAMPLE-GROUP',
    targetGuildCode: primary,
    guilds: [primary, ...(single ? [] : [second])].map((guildCode) => ({
      guildCode,
      displayName: guildCode === primary ? 'Example Valley' : 'Example Harbor',
      clusterCode: 'EXAMPLE-GROUP',
      timeZone: 'UTC'
    })),
    members: single ? members : members.concat(others),
    seasons,
    baseline: projection(primary),
    swap: options.swap
      ? {
          outgoing,
          incoming,
          targetGuildBefore: projection(primary),
          targetGuildAfter: projection(primary, 640000),
          targetGuildDelta: difference(640000),
          partnerGuildBefore: projection(second),
          partnerGuildAfter: projection(second, -120000),
          partnerGuildDelta: difference(-120000),
          combinedDelta: difference(520000, 160)
        }
      : null,
    optimizer:
      options.include_optimizer && !single
        ? others.map((candidate, index) => ({
            candidatePlayerId: candidate.playerId,
            candidateDisplayName: candidate.displayName,
            candidateGuildCode: candidate.guildCode,
            replacedPlayerId: members[index]!.playerId,
            replacedDisplayName: members[index]!.displayName,
            baseline: summary(primary),
            projected: summary(primary, 640000 - index * 110000),
            delta: difference(640000 - index * 110000),
            fitDamage: 910000 - index * 110000,
            sampleCount: 12 - index,
            reasons: ['Higher damage on early Legendary stages.']
          }))
        : [],
    investments: options.include_investments
      ? ['Bellator', 'Eldryon', 'Re’vas'].map((heroName, index) => ({
          playerId: members[index]!.playerId,
          displayName: members[index]!.displayName,
          heroName,
          unitId: null,
          state: index === 0 ? 'Weak' : 'Suitable',
          priorityScore: 88 - index * 4,
          bossNames: bossNames.slice(index, index + 2),
          raritySets: ['L1', 'L2'],
          currentRank: 'Gold I',
          currentAbilities: { active: 30, passive: 35 },
          recommendation: 'Raise the active ability before the next rotation.'
        }))
      : [],
    warnings: []
  }
}

export function planningApi(scene: string) {
  const savedRow = (plan: GeneratedSeasonPlanPayload, id: string) => ({
    id,
    season_id: plan.season_id,
    start_at: plan.season_start_at,
    end_at: plan.season_end_at,
    snapshot_at: plan.snapshot_at,
    kind: 'replan',
    baseline_key: null,
    baseline_plan_id: null,
    trigger: 'ui_generate',
    seed: null,
    plan_hash: null,
    plan_metrics: plan.plan.metrics,
    resolved_options: null,
    created_by: null,
    created_at: plan.snapshot_at,
    updated_at: plan.snapshot_at,
    plan
  })
  let saved =
    scene === 'empty'
      ? []
      : [
          savedRow(
            examplePlan('112', 'example-first', false, atHour(-1)),
            'example-saved'
          )
        ]
  let failed = false
  let number = 1
  return (url: URL, method: string, init?: RequestInit) => {
    const params = url.searchParams
    const id = params.get('id')
    const season = params.get('season') ?? '112'
    const config =
      params.get('config_id') ??
      (season === '111' ? 'example-second' : 'example-first')
    const when = params.get('snapshot_at') ?? atHour(0)
    const error = (message: string) =>
      Response.json({ error: message }, { status: 503 })
    const test = (state: string) => {
      if (scene !== state || failed) return false
      failed = true
      return true
    }
    if (!url.pathname.startsWith('/api/guild-raid/season-plan'))
      return new Response(null, { status: 405 })
    if (url.pathname.endsWith('/snapshot') && method === 'GET') {
      if (test('failed')) return error('The snapshot could not be loaded.')
      return Response.json({
        snapshot: sampleSnapshot(season, config, when),
        roster,
        detectedConfigId: config
      })
    }
    if (url.pathname.endsWith('/generate') && method === 'GET') {
      if (test('generation-error'))
        return error('The calculation was interrupted.')
      const result = examplePlan(season, config, scene === 'empty', when)
      return Response.json({
        ...result,
        time_zone: params.get('time_zone') ?? 'UTC',
        sessions_per_day: Number(params.get('sessions_per_day') ?? 1),
        lookback_days: Number(params.get('lookback_days') ?? 30)
      })
    }
    if (url.pathname.endsWith('/roster-strategy') && method === 'POST') {
      const options: StrategyRequestBody = JSON.parse(String(init?.body))
      if (
        test('strategy-error') ||
        (options.swap && test('swap-error')) ||
        (options.include_optimizer && test('optimizer-error'))
      )
        return error('Strategy calculation interrupted.')
      const data = exampleStrategy(options, scene === 'solo')
      if (scene === 'many-priorities') {
        data.investments = Array.from({ length: 48 }, (_, index) => ({
          ...data.investments[index % 3]!,
          displayName: 'Example Reader ' + (index + 1),
          playerId: 'example-reader-' + index
        }))
        data.warnings = ['Optimizer evaluated 6 of 20 candidate swaps.']
      }
      if (scene === 'shared-name') {
        data.guilds = data.guilds.map((guild) => ({
          ...guild,
          displayName: 'Example Fields'
        }))
      }
      return Response.json(data)
    }
    if (url.pathname.endsWith('/save') && method === 'POST') {
      if (test('save-error')) return error('The plan could not be saved.')
      const body = JSON.parse(String(init?.body))
      const key = body.id ?? 'example-saved-' + number++
      saved = [
        savedRow(body.plan, key),
        ...saved.filter((row) => row.id !== key)
      ]
      return Response.json({ success: true, id: key })
    }
    if (method === 'GET' && id) {
      if (test('load-error')) return error('That plan could not be opened.')
      return Response.json(
        { plan: saved.find((row) => row.id === id) },
        { headers: { 'Cache-Control': 'no-store' } }
      )
    }
    if (method === 'GET') {
      if (test('list-error')) return error('Saved plans are unavailable.')
      return Response.json(
        {
          plans: saved.filter(
            (row) => row.season_id === params.get('season_id')
          )
        },
        { headers: { 'Cache-Control': 'no-store' } }
      )
    }
    if (method === 'DELETE' && id) {
      if (test('delete-error')) return error('That plan could not be deleted.')
      saved = saved.filter((row) => row.id !== id)
      return Response.json({ success: true })
    }
    return new Response(null, { status: 405 })
  }
}

import type {
  CoachingTask,
  MemberDetailResponse,
  MemberSignalRow,
  MemberBossVerdict,
  OfficerBriefingResponse
} from '@/app/lib/officer-briefing/types'

const swaps = [{ out: 'Bellator', in: 'Eldryon' }]
function member(
  displayName: string,
  bucket: MemberSignalRow['bucket'],
  score: number
): MemberSignalRow {
  const strong = bucket === 'recognition'
  const upgrade = bucket === 'team_upgrade'
  return {
    displayName,
    bucket,
    battleCount: 8,
    worstBattleCount: 4,
    worstBossName: 'Magnus',
    worstEncounterId: 0,
    tokenCapRisk: upgrade,
    estimatedCapWaste: upgrade ? 1 : null,
    worstVsGuildPct: strong ? null : -18,
    bestVsGuildPct: strong ? 21 : null,
    targetScore: score,
    rosterAdjustedPct: strong ? 16 : upgrade ? -9 : -14,
    classification: strong
      ? 'doing_great'
      : upgrade
        ? 'needs_support_wrong_team'
        : 'needs_support_correct_team',
    confidence: 'high',
    tokensAvailable: upgrade ? 3 : 2,
    tokenCapacity: 3,
    readyNowUpside: upgrade ? 46000 : null,
    swaps: upgrade ? swaps : [],
    lastBattleSecondsAgo: 3100,
    strongStreak: strong ? 4 : null
  }
}

const needsReview = [
  member('Example Atlas', 'needs_review', 0.86),
  member('Example Forge', 'needs_review', 0.91),
  member('Example Vanguard with a long display name', 'needs_review', 0.95)
]
const recognition = [member('Example Juniper', 'recognition', 1.21)]
const teamUpgrades = [member('Example Cedar', 'team_upgrade', 1.01)]
const report: OfficerBriefingResponse = {
  context: {
    guildName: 'Example Alliance',
    guildCode: 'EXAMPLE',
    season: '112',
    activeBossLabel: 'Magnus L4',
    activeBossHpPct: 61,
    openTargetsLabel: 'Prime 2',
    unassignedAttacks: 3,
    seasonOutlook: {
      lap: 5,
      pctIntoLap: 40,
      bossName: 'Mortarion',
      confidence: 'medium'
    },
    capacityLeft: 2330000,
    membersCappingWithin12h: 1,
    nextReviewSeconds: 2700,
    generatedAt: '2030-01-04T14:00:00Z'
  },
  needsReview,
  recognition,
  teamUpgrades,
  tokenRisk: teamUpgrades,
  counts: {
    needsReview: needsReview.length,
    recognition: recognition.length,
    tokenRisk: 1,
    teamUpgrades: teamUpgrades.length
  },
  teamUpgradeUpsideTotal: 46000,
  patterns: [
    {
      kind: 'positive_trend',
      title: 'More damage per attack',
      detail:
        'Four members improved their average hit against Magnus this lap.',
      href: null,
      ctaLabel: null
    }
  ]
}

function detail(displayName: string): MemberDetailResponse {
  const signal = [...needsReview, ...teamUpgrades, ...recognition].find(
    (row) => row.displayName === displayName
  )
  const upgrade = signal?.bucket === 'team_upgrade'
  const strong = signal?.bucket === 'recognition'
  const expected = strong ? 380000 : 325000
  const actual = strong ? 460000 : upgrade ? 325000 : 279500
  const best = upgrade ? 371000 : expected
  const used = ['Bellator', 'Calgar', 'Ragnar', 'Aethana', 'Revas']
  const recommended = upgrade ? ['Eldryon', ...used.slice(1)] : used
  const team = (heroes: string[]) => ({
    composition: heroes.join(', '),
    heroes,
    mow: null,
    metaTeam: null
  })
  const verdict: MemberBossVerdict = {
    bossName: 'Magnus',
    bossType: 'example-raid',
    encounterId: 0,
    rarity: 'Legendary',
    classification: signal?.classification ?? 'insufficient_data',
    confidence: 'high',
    actualAvg: actual,
    expectedForUsedTeam: expected,
    expectedForBestFieldable: best,
    executionGap: expected - actual,
    selectionGap: best - expected,
    readyNowUpside: Math.max(0, best - actual),
    battleCount: 4,
    swaps: upgrade ? swaps : [],
    teamUsed: team(used),
    bestFieldable: team(recommended),
    usedTeamHash: 'example-team',
    recommendedTeamHash: upgrade ? 'example-change' : null,
    recommendation: strong
      ? 'Recognize the last four attacks against Magnus.'
      : upgrade
        ? 'Try Eldryon in place of Bellator for the next attack.'
        : 'Review the last four hits together before the next attempt.'
  }
  return {
    displayName,
    guildCode: 'EXAMPLE',
    season: '112',
    rosterSyncedAt: null,
    lastBattleSecondsAgo: 3100,
    headline: verdict,
    verdicts: [verdict],
    coachingNote: 'Hi ' + displayName + '! ' + verdict.recommendation,
    recentAttacks: [-31000, 18000, -6000, 19000].map((delta, index) => ({
      startedAt: new Date(Date.UTC(2030, 0, index + 1)).toISOString(),
      damage: actual + delta,
      expected: best,
      bossName: 'Magnus'
    }))
  }
}

const task: CoachingTask = {
  id: 'example-coaching-task',
  displayName: 'Example Cedar',
  season: '112',
  bossType: 'Magnus',
  encounterIndex: 0,
  raritySet: 'Legendary',
  classification: 'needs_support_wrong_team',
  confidence: 'high',
  readyNowUpside: 46000,
  recommendedSwaps: swaps,
  sourceBattleCount: 4,
  status: 'open',
  resolution: null,
  createdAt: report.context.generatedAt,
  updatedAt: report.context.generatedAt,
  resolvedAt: null
}

export const exampleTeam = Object.entries({
  Bellator: 'ultraInceptorSgt',
  Calgar: 'ultraCalgar',
  Ragnar: 'spaceBlackmane',
  Aethana: 'eldarAutarch',
  Revas: 'tauCrisis',
  Eldryon: 'eldarFarseer'
}).map(([display_name, portrait]) => ({
  display_name,
  web_icon_url: '/images/portraits/' + portrait + '.webp'
}))

export function officerExample(url: URL, method: string, id: string) {
  if (method !== 'GET')
    return Response.json({ error: 'Read-only example' }, { status: 405 })
  if (id.endsWith('--officer-forbidden'))
    return Response.json({ error: 'Unavailable' }, { status: 403 })
  if (url.pathname === '/api/officer/briefing') return Response.json(report)
  if (url.pathname === '/api/officer/member-detail')
    return id.endsWith('--officer-unavailable')
      ? Response.json({ error: 'Unavailable' }, { status: 503 })
      : Response.json(detail(url.searchParams.get('display_name') ?? ''))
  if (url.pathname === '/api/officer/coaching-tasks')
    return Response.json({ tasks: [{ task, followUp: null }] })
  return Response.json({ error: 'Unknown example' }, { status: 404 })
}

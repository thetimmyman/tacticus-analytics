import assert from 'node:assert/strict'
import { planSeason } from '../../../app/lib/boss-assignments/season-planner/planner-engine.ts'
import { batchSummaries } from '../../../app/lib/boss-assignments/season-planner/roster-strategy/batch.ts'

const day = 86400000
const start = Date.UTC(2026, 0, 1)
const ids = ['z', 'A', 'a', 'ä', 'B', 'b']
const codes = ['L1', 'L2', 'L3']
const groups = [
  [],
  [0],
  [3, 1],
  [1, 3],
  [0, 2, 4],
  [5, 2, 4],
  [0, 5, 4],
  [0, 2, 5],
  [0, 2, 4, 1, 3, 5]
]

export function compareRosterBatches() {
  let fullCalls = 0,
    batchCalls = 0,
    sessions = 0,
    actions = 0
  for (let seed = 0; seed < 64; seed++) {
    const end = start + ((seed % 5) + 1) * day
    const players = ids.map((playerId, i) => ({
      playerId,
      displayName: playerId,
      tokenState: {
        available: ((seed + i) % 4) + 0.25,
        nextRegenAt: i % 3 ? start + ((i - 2) * day) / 4 : null
      },
      seasonSpent: i === 4 ? 27.9 : i === 5 ? 28 : 0,
      capacity: i + 0.49,
      sessionsAt:
        seed === 1
          ? []
          : [
              end,
              start + day,
              start - 1,
              start,
              start + day / 2 + 0.3,
              start + day,
              end - 1
            ]
    }))
    const rosters = groups.map((group) => group.map((i) => players[i]))
    const stageTemplates = codes.map((stageCode, i) => ({
      stageCode,
      encounters: [0, 1, 2].map((id) => ({
        bossName: stageCode + '-' + id,
        maxHp: seed % 11 === 0 ? 0 : ((seed + i + id) % 4) * 10
      }))
    }))
    const index = seed % 3
    const stageCode = codes[index]
    const loopIndex = index === 2 && seed % 2 ? 2 : 0
    const initialRaidState = {
      stageCode,
      loopIndex,
      encounters: stageTemplates[index].encounters.map((e, encounterId) => ({
        ...e,
        encounterId,
        stageCode,
        loopIndex,
        bossName: encounterId === 0 ? 'alias' : e.bossName,
        remainingHp: encounterId === 0 ? 5 : e.maxHp
      }))
    }
    const season = {
      initialRaidState,
      stageTemplates: seed % 7 === 0 ? stageTemplates.slice(1) : stageTemplates,
      progressionConfig: {
        firstPassSequence: codes,
        loopSequence: codes.slice(1)
      },
      options: {
        snapshotAt: start,
        seasonEndAt: end,
        stamina: { max: 3, amountPerTick: 1, regenerationSeconds: 43200 },
        optionalSpendMinHpMultiplier: 1.25,
        seasonMaxTokens: 28
      },
      estimateDamage: ({ playerId, encounter }) => {
        if (seed % 13 === 0) return 0
        const k = ids.indexOf(playerId) + seed + encounter.encounterId
        return encounter.bossName === 'alias'
          ? (k % 3) * 11
          : [0, 8, 10.5, 13.1, 100][k % 5]
      }
    }
    const estimateDamage = season.estimateDamage
    const expected = rosters.map((row) => {
      const plan = planSeason({
        ...season,
        players: row,
        estimateDamage: (args) => {
          fullCalls++
          return estimateDamage(args)
        }
      })
      const hits = plan.sessions.flatMap((s) => s.actions)
      sessions += plan.sessions.length
      actions += hits.length
      const sum = (key) => hits.reduce((n, a) => n + a[key], 0)
      return {
        guildCode: 'G',
        memberCount: row.length,
        tokensSpent: plan.metrics.tokensSpent,
        tokensHeld: plan.sessions.reduce((n, s) => n + s.tokensHeld, 0),
        wastedTokens: plan.metrics.wastedTokens,
        bossesDefeated: plan.metrics.bossesDefeated,
        loopAdvances: plan.metrics.loopAdvances,
        finalStageCode: plan.finalRaidState.stageCode,
        finalLoopIndex: plan.finalRaidState.loopIndex,
        appliedDamage: Math.round(sum('appliedDamage')),
        expectedDamage: Math.round(sum('expectedDamage')),
        overkillDamage: Math.round(sum('overkillDamage')),
        tokenEfficiency: hits.length
          ? Math.round(sum('appliedDamage') / hits.length)
          : 0,
        tokensRemainingSpendable: Math.round(
          row.reduce((n, p) => n + p.capacity, 0)
        )
      }
    })
    const actual = batchSummaries(
      {
        ...season,
        estimateDamage: (args) => {
          batchCalls++
          return estimateDamage(args)
        }
      },
      'G',
      rosters,
      (id) => players[ids.indexOf(id)]
    )
    assert.deepEqual(actual, expected, 'roster season ' + seed)
  }
  assert.ok(batchCalls < fullCalls)
  console.log('Roster parity: 576 full plans vs 64 batches', {
    sessions,
    actions,
    fullCalls,
    batchCalls
  })
}

// The web and CommonJS loader fixtures have no compiled binary. Decode the
// numeric wire input back into a full plan, independently exercising packing.
export function referenceRoster(input) {
  const {
    hp,
    edges,
    players,
    groups,
    events,
    start,
    end,
    max,
    tick,
    cap,
    mult,
    looping
  } = JSON.parse(input)
  const stages = hp.map((values, i) => ({
    stageCode: String(i),
    encounters: values.map((maxHp, id) => ({ maxHp, bossName: String(id) }))
  }))
  // These fixtures always contain the entire repeating sequence.
  const firstPassSequence = ['0']
  const loopSequence = []
  let stage = 0
  for (let i = 0; i < stages.length; i++) {
    const [next, wrap] = edges[stage][Number(looping)]
    stage = next
    if (wrap) break
    firstPassSequence.push(String(next))
  }
  for (let i = 0; i < stages.length; i++) {
    loopSequence.push(String(stage))
    const [next, wrap] = edges[stage][1]
    if (wrap) break
    stage = next
  }
  const initialRaidState = {
    stageCode: '0',
    loopIndex: 0,
    encounters: stages[0].encounters.map((e, encounterId) => ({
      ...e,
      remainingHp: e.maxHp,
      stageCode: '0',
      loopIndex: 0,
      encounterId
    }))
  }
  return Float64Array.from(
    groups.flatMap((group) => {
      const plan = planSeason({
        initialRaidState,
        stageTemplates: stages.slice(1),
        progressionConfig: { firstPassSequence, loopSequence },
        options: {
          snapshotAt: start,
          seasonEndAt: end,
          stamina: { max, regenerationSeconds: tick / 1000, amountPerTick: 1 },
          seasonMaxTokens: cap,
          optionalSpendMinHpMultiplier: mult
        },
        players: group.map((i) => ({
          playerId: String(i),
          displayName: String(i),
          sessionsAt: events.filter((e) => e[1] === i).map((e) => e[0]),
          tokenState: {
            available: players[i].available,
            nextRegenAt: players[i].next
          },
          seasonSpent: players[i].spent
        })),
        estimateDamage: ({ playerId, encounter }) =>
          players[playerId].damage[encounter.stageCode][encounter.encounterId]
      })
      const hits = plan.sessions.flatMap((s) => s.actions)
      const sum = (key) => hits.reduce((n, a) => n + a[key], 0)
      return [
        plan.metrics.tokensSpent,
        plan.sessions.reduce((n, s) => n + s.tokensHeld, 0),
        plan.metrics.wastedTokens,
        plan.metrics.bossesDefeated,
        plan.metrics.loopAdvances,
        Number(plan.finalRaidState.stageCode),
        sum('appliedDamage'),
        sum('expectedDamage'),
        sum('overkillDamage')
      ]
    })
  )
}

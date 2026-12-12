import type {
  CompareMode,
  PerformanceMode,
  PreparedPerformanceSummary,
  TokenWeightingMode
} from '../performance/types'
import type { PlayerAggregateRow } from '@/app/lib/boss-assignments/performance-leaderboard-aggregate'
import type { RaidReport } from './raid'
import type { BossReport } from './single-boss'
import type { PlayerTokens } from '../token-usage/types'
import { memberName } from './labels'
import { amount, byRelative, versus, type Board } from './board'

type Usage = Pick<
  PlayerTokens,
  'userId' | 'displayName' | 'totalTokens' | 'bossTokens' | 'primeTokens'
> &
  Partial<Pick<PlayerTokens, 'tokensByRarity'>>

function scope(rarities: readonly string[]) {
  return rarities.length === 6 || rarities.length === 0
    ? 'All rarities'
    : rarities.join(' + ')
}

export function usageBoard(
  guild: string,
  season: string,
  rarities: readonly string[],
  players: readonly Usage[]
): Board {
  const filtered = rarities.length > 0 && rarities.length < 6
  // Season totals can be populated by a separate, unfiltered counter.
  const lines = players
    .map((p) => {
      const split = filtered
        ? rarities.map(
            (r) =>
              p.tokensByRarity?.[
                r.toLowerCase() as keyof PlayerTokens['tokensByRarity']
              ] ?? 0
          )
        : [p.bossTokens, p.primeTokens]
      const tokens = filtered ? split.reduce((a, b) => a + b, 0) : p.totalTokens
      return { name: memberName(p.displayName, p.userId), split, tokens }
    })
    .sort((a, b) => b.tokens - a.tokens)
  const total = lines.reduce((n, p) => n + p.tokens, 0)
  const avg = total / players.length
  return {
    mode: 'Guild Raid',
    title: 'Token usage',
    guild,
    period: 'Season ' + season + ' · ' + scope(rarities),
    stats: [
      { label: 'Tokens used', value: amount(total) },
      ...(filtered
        ? [
            { label: 'Members', value: amount(players.length) },
            {
              label: 'Active',
              value: amount(lines.filter((r) => r.tokens > 0).length)
            }
          ]
        : [
            {
              label: 'Boss',
              value: amount(players.reduce((n, p) => n + p.bossTokens, 0))
            },
            {
              label: 'Side',
              value: amount(players.reduce((n, p) => n + p.primeTokens, 0))
            }
          ]),
      { label: 'Per member', value: players.length ? avg.toFixed(1) : '—' }
    ],
    columns: [...(filtered ? rarities : ['Boss', 'Side']), 'Used'],
    rows: lines.map(({ name, split, tokens }) => ({
      name,
      values: [...split, tokens].map(amount),
      relative: versus(tokens, avg)
    })),
    benchmark: 'vs avg',
    note: 'Tokens used vs the average across the listed members, including members with no recorded attacks.'
  }
}

interface PerformanceOptions {
  guild: string
  season: string
  history: boolean
  rarities: readonly string[]
  compareMode: CompareMode
  mode: PerformanceMode
  approximate: boolean
  weighting?: TokenWeightingMode
  includePrimes: boolean
  loopRange?: { start: number; end: number } | null
  targets?: ReadonlyMap<
    string,
    Pick<
      PlayerAggregateRow,
      'tokensSpent' | 'scoredBossCount' | 'bossCount' | 'weightedScore'
    >
  >
  players: readonly (Pick<
    PreparedPerformanceSummary,
    | 'displayName'
    | 'playerId'
    | 'performanceValue'
    | 'boss_hits'
    | 'prime_hits'
    | 'total_battles'
  > &
    Partial<Pick<PreparedPerformanceSummary, 'tokenRatioApplied'>>)[]
}

export function performanceBoard(o: PerformanceOptions): Board {
  const target = o.mode === 'target-weighted'
  const token = o.mode === 'token-weighted'
  const season = o.history
    ? 'Seasons ' + (Number(o.season) - 5) + '–' + (Number(o.season) - 1)
    : 'Season ' + o.season
  const loops =
    target && o.loopRange
      ? ' · Loops ' + (o.loopRange.start + 1) + '–' + (o.loopRange.end + 1)
      : ''
  const bossOnly = target ? !o.includePrimes : o.compareMode.endsWith('-boss')
  const basis = target ? 'target' : o.compareMode.split('-')[0]
  const rows = o.players
    .map((p) => {
      const score = p.performanceValue
      const metric = o.targets?.get(p.playerId ?? '')
      const valid =
        Number.isFinite(score) &&
        (!target || (metric ? metric.weightedScore != null : score > 0))
      return {
        name: memberName(p.displayName, p.playerId),
        values: target
          ? [
              metric ? amount(metric.tokensSpent) : '—',
              metric ? metric.scoredBossCount + '/' + metric.bossCount : '—',
              valid ? score.toFixed(2) : '—'
            ]
          : [
              amount(p.boss_hits),
              amount(p.prime_hits),
              amount(p.total_battles),
              ...(token
                ? [
                    p.tokenRatioApplied != null
                      ? p.tokenRatioApplied.toFixed(2) + '×'
                      : '—'
                  ]
                : [])
            ],
        relative: valid ? (target ? versus(score, 1) : score) : null
      }
    })
    .sort(byRelative)
  const scoring = target ? 'Target' : token ? 'Token' : 'Battle'
  const weight = token
    ? ' · ' + (o.weighting === 'average' ? 'average' : 'max') + ' weight'
    : ''
  return {
    mode: 'Guild Raid',
    title: 'Player performance',
    guild: o.guild,
    period: season + ' · ' + scope(o.rarities) + loops,
    stats: [
      { label: 'Members', value: amount(rows.length) },
      { label: 'Scoring', value: scoring },
      { label: 'Encounters', value: bossOnly ? 'Bosses' : 'Boss + side' },
      {
        label: 'Above ' + basis,
        value: amount(
          rows.filter((r) => r.relative !== null && r.relative > 0).length
        )
      }
    ],
    columns: target
      ? ['Tokens', 'Scored', 'Score']
      : ['Boss hits', 'Side hits', 'Battles', ...(token ? ['Weight'] : [])],
    rows,
    benchmark: 'vs ' + basis,
    note: target
      ? 'A score of 1.00 meets the damage target. Scored shows encounters with a target out of all encounters played.'
      : (o.approximate && token ? 'Estimated token weights. ' : '') +
        scoring +
        ' scoring' +
        weight +
        ' · ' +
        (bossOnly ? 'Main boss comparison only. ' : '') +
        'Hit counts cover scored battles. Full token totals are on Token Usage.'
  }
}

export function seasonBoard(
  guild: string,
  season: string,
  raid: RaidReport
): Board {
  return {
    mode: 'Guild Raid',
    title: 'Season recap',
    guild,
    period: 'Season ' + season + ' · All rarities',
    stats: [
      { label: 'Tokens used', value: amount(raid.tokens) },
      { label: 'Battle damage', value: amount(raid.damage) },
      { label: 'Damage / token', value: amount(raid.damage / raid.tokens) },
      {
        label: 'Loops cleared',
        value: amount(raid.loops.filter((l) => l.complete).length)
      }
    ],
    columns: ['Boss', 'Side', 'Tokens', 'Dmg / tok', 'Damage'],
    rows: raid.players.map((p) => ({
      name: p.name,
      values: [
        p.tokens - p.primes,
        p.primes,
        p.tokens,
        p.damage / p.tokens,
        p.damage
      ].map(amount),
      relative: p.relative
    })),
    benchmark: 'vs guild',
    note: 'Ranked by % vs guild on scored hits against the same encounters. Tokens include side bosses and finishes. Bombs excluded.'
  }
}

export function bossBoard(
  guild: string,
  season: string,
  boss: BossReport,
  loopNumber?: number
): Board {
  const loop = boss.loops.find((l) => l.number === loopNumber)
  if (loopNumber != null && !loop)
    throw Error('Boss was not fought on the selected loop')
  const data = loop?.stats ?? boss.season
  const phase = loop
    ? 'Loop ' + loop.number + (loop.complete ? '' : ' · Partial')
    : 'Overall season'
  const level = boss.level + (boss.id ? ' · Side ' + boss.id : '')
  return {
    guild,
    mode: 'Guild Raid',
    title: boss.name,
    period: ['Season ' + season, level, phase].join(' · '),
    stats: [
      {
        label: boss.id ? 'Side tokens' : 'Boss tokens',
        value: amount(data.tokens)
      },
      { label: 'Damage', value: amount(data.damage) },
      {
        label: 'Guild avg hit',
        value: data.avg == null ? '—' : amount(data.avg)
      },
      { label: 'Members', value: amount(data.players.length) }
    ],
    columns: ['Tokens', 'Scored', 'Avg hit', 'Best hit', 'Damage'],
    rows: data.players.map((p) => ({
      name: p.name,
      relative: p.relative,
      values: [p.tokens, p.scored, p.average, p.best, p.damage].map((v) =>
        v == null ? '—' : amount(v)
      )
    })),
    benchmark: 'vs guild',
    focus: {
      title: boss.name,
      assetName: boss.assetName,
      level,
      squad: data.squad,
      usage: data.usage,
      median: data.median,
      best: data.best,
      sides: data.sides
    },
    note: 'Ranked by scored hit average vs guild on this encounter. All attacks cost tokens. Zero damage and low finishing hits are unscored.'
  }
}

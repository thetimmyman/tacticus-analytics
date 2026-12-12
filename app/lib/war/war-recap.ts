import type {
  WarPointsRow,
  WarRow
} from '@/app/(dashboard)/wars/_components/_hooks/useWarAnalyticsData'
import { memberName } from '@/app/components/season-recap/labels'
import {
  amount,
  byRelative,
  versus,
  type Board
} from '@/app/components/season-recap/board'

type Score = Pick<
  WarPointsRow,
  | 'player'
  | 'playerId'
  | 'attempts'
  | 'suc'
  | 'atk'
  | 'buf'
  | 'bon'
  | 'tok'
  | 'total'
>

export function warBoard(
  guild: string,
  wars: readonly Pick<WarRow, 'war_result' | 'war_season'>[],
  totalWars: number,
  players: readonly Score[]
): Board {
  const seasons = [...new Set(wars.map((w) => w.war_season))]
  const season =
    seasons.length === 1 && seasons[0] != null
      ? 'Season ' + seasons[0]
      : 'Selected wars'
  const record = (result: string) =>
    wars.filter((w) => w.war_result === result).length
  const tokens = players.reduce((sum, p) => sum + p.attempts, 0)
  const points = players.reduce((sum, p) => sum + p.total, 0)
  const rate = points / tokens
  const count =
    wars.length === totalWars
      ? String(totalWars)
      : wars.length + ' of ' + totalWars
  return {
    mode: 'Guild War',
    title: 'War points',
    guild,
    period: season + ' · ' + count + (totalWars === 1 ? ' war' : ' wars'),
    stats: [
      {
        label: 'Record',
        value:
          record('win') + 'W ' + record('loss') + 'L ' + record('draw') + 'D'
      },
      { label: 'Tokens used', value: amount(tokens) },
      { label: 'War points', value: amount(points) },
      { label: 'Points / token', value: tokens ? rate.toFixed(2) : '—' }
    ],
    columns: ['Tokens', 'Wins', 'Atk', 'Buff', 'Bonus', 'Pen', 'Points'],
    rows: players
      .map((p) => ({
        name: memberName(p.player, p.playerId),
        values: [p.attempts, p.suc, p.atk, p.buf, p.bon, p.tok, p.total].map(
          amount
        ),
        relative: p.attempts ? versus(p.total / p.attempts, rate) : null
      }))
      .sort(byRelative),
    benchmark: 'vs guild',
    note: 'War points per token vs guild average, including bonuses and penalties. Each completed attack costs one token.'
  }
}

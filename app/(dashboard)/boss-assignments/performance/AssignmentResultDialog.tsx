'use client'
import { useId } from 'react'
import { ArrowUpRight, ChevronDown } from 'lucide-react'
import { ModalShell } from '@/app/components/ui/ModalShell'
import { PlayerLink } from '@/app/components/ui/PlayerLink'
import { BossPortrait } from '@/app/components/ui/BossPortrait'
import { ScoreTrack } from '@/app/components/performance/ScoreTrack'
import {
  targetEncounter,
  targetSources
} from '@/app/components/performance/target-encounter'
import { hasPerformanceScore } from '@/app/lib/boss-assignments/performance-leaderboard-aggregate'
import type { TokenPerformanceEntry } from '@/app/lib/boss-assignments/token-performance-types'
import { formatNumber } from '@/app/lib/utils/number-format'
import { type Result, scoreText } from './results'

function BossRow({
  bossKey,
  entry
}: {
  bossKey: string
  entry: TokenPerformanceEntry
}) {
  const boss = targetEncounter(bossKey, entry.encounterId ?? 0)
  const counted = hasPerformanceScore(entry)
  const loops = Object.values(entry.perLoop ?? {})
    .filter((loop) => loop.tokensSpent > 0)
    .sort((a, b) => a.loopIndex - b.loopIndex)
  const expected =
    entry.expectedDamage != null && entry.expectedDamage > 0
      ? formatNumber(Math.round(entry.expectedDamage))
      : '—'
  return (
    <li className="py-1 first:pt-0 last:pb-0">
      <details className="group">
        <summary className="flex min-h-14 cursor-pointer list-none items-center gap-2 rounded-lg py-1 hover:bg-(--hover-bg) [&::-webkit-details-marker]:hidden">
          {boss.portrait && (
            <span aria-hidden className="shrink-0">
              <BossPortrait
                bossName={boss.portrait}
                variant="thumbnail"
                size="small"
                lazy={false}
              />
            </span>
          )}
          <span className="min-w-0 flex-1">
            <strong className="block text-sm wrap-anywhere">
              {boss.label}
            </strong>
            <span className="block text-xs text-secondary-wh40k">
              {entry.tokensSpent} {entry.tokensSpent === 1 ? 'token' : 'tokens'}{' '}
              · {formatNumber(entry.actualDamage)} damage
            </span>
          </span>
          <span className="text-sm font-semibold tabular-nums">
            {counted ? scoreText(entry.score) : 'Unscored'}
          </span>
          <ChevronDown
            aria-hidden
            className="size-4 shrink-0 group-open:rotate-180"
          />
        </summary>
        <div className="mb-1 space-y-2 rounded-lg bg-(--hover-bg) p-2.5 text-sm tabular-nums">
          <p className="text-xs text-secondary-wh40k">
            <span className="font-semibold text-primary-wh40k">
              {targetSources[entry.tier]}
            </span>
            {entry.expectedTokens != null && entry.expectedTokens > 0 && (
              <>
                {' '}
                ·{' '}
                <span>
                  {formatNumber(entry.expectedTokens)} guild{' '}
                  {entry.expectedTokens === 1 ? 'token' : 'tokens'} to defeat
                  this boss
                </span>
              </>
            )}
          </p>
          <dl className="grid grid-cols-2 gap-2">
            {[
              ['Actual damage', formatNumber(entry.actualDamage)],
              ['Expected damage', expected]
            ].map(([name, n]) => (
              <div key={name}>
                <dt className="text-xs text-secondary-wh40k">{name}</dt>
                <dd className="font-semibold wrap-anywhere">{n}</dd>
              </div>
            ))}
          </dl>
          {!counted && (
            <p className="text-xs">These tokens count toward usage only.</p>
          )}
          {loops.length > 0 && (
            <table className="w-full table-fixed text-right text-xs">
              <caption className="sr-only">
                {boss.label} results by loop
              </caption>
              <thead className="text-secondary-wh40k">
                <tr>
                  <th scope="col" className="text-left">
                    Loop
                  </th>
                  <th scope="col" className="w-12">
                    Tokens
                  </th>
                  <th scope="col" className="w-[36%]">
                    Damage
                  </th>
                  <th scope="col" className="w-13">
                    Score
                  </th>
                </tr>
              </thead>
              <tbody>
                {loops.map((loop) => (
                  <tr
                    key={loop.loopIndex}
                    className="border-t border-(--card-border)"
                  >
                    <th scope="row" className="py-1.5 text-left">
                      <span className="sr-only">Loop {loop.loopIndex + 1}</span>
                      <span aria-hidden>{loop.loopIndex + 1}</span>
                    </th>
                    <td>{loop.tokensSpent}</td>
                    <td className="wrap-anywhere">
                      {formatNumber(loop.actualDamage)}
                    </td>
                    <td>{scoreText(counted ? loop.score : null)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </details>
    </li>
  )
}
export function AssignmentResultDialog({
  player,
  entries,
  guildCode,
  season,
  limit,
  onClose
}: {
  player: Result
  entries: Record<string, TokenPerformanceEntry>
  guildCode: string
  season: string
  limit: number
  onClose: () => void
}) {
  const title = useId()
  const bosses = Object.entries(entries)
    .filter(([, entry]) => entry.tokensSpent > 0)
    .sort(
      ([aKey, a], [bKey, b]) =>
        b.tokensSpent - a.tokensSpent || aKey.localeCompare(bKey, 'en-US')
    )
  const tokens = bosses.reduce(
    (sum, [, entry]) =>
      sum + (hasPerformanceScore(entry) ? entry.tokensSpent : 0),
    0
  )
  return (
    <ModalShell titleId={title} size="md" onClose={onClose}>
      <header>
        <p className="text-xs text-secondary-wh40k">
          Season {season}
          {player.rank != null ? ' · Rank ' + player.rank : ''}
        </p>
        <h2 id={title} className="text-lg font-bold wrap-anywhere">
          {player.label}
        </h2>
      </header>
      <div className="rounded-lg border border-(--card-border) bg-(--hover-bg) p-3">
        <div className="flex items-center gap-3">
          <strong className="text-xl tabular-nums">
            {player.weightedScore == null
              ? 'Unscored'
              : scoreText(player.weightedScore)}
          </strong>
          {player.weightedScore != null && (
            <ScoreTrack value={player.weightedScore} target limit={limit} />
          )}
        </div>
        {player.tokensSpent > 0 && (
          <p className="mt-1 text-sm text-secondary-wh40k">
            {tokens} of {player.tokensSpent} tokens counted toward the score.
            Each boss score is weighted by the tokens spent there.
          </p>
        )}
      </div>
      {bosses.length > 0 ? (
        <section>
          <h3 className="text-sm font-semibold">
            Bosses · {player.scoredBossCount} of {player.bossCount} scored
          </h3>
          <ul className="mt-1 divide-y divide-(--card-border)">
            {bosses.map(([bossKey, entry]) => (
              <BossRow key={bossKey} bossKey={bossKey} entry={entry} />
            ))}
          </ul>
        </section>
      ) : (
        <p className="text-sm text-secondary-wh40k">
          No tokens spent on qualifying bosses this season.
        </p>
      )}
      <PlayerLink
        hideWhenUnavailable
        playerName={player.playerName}
        season={season}
        guild={guildCode}
        className="inline-flex min-h-11 items-center gap-1 text-sm font-semibold underline underline-offset-4"
      >
        Player report <ArrowUpRight aria-hidden className="size-4" />
      </PlayerLink>
    </ModalShell>
  )
}

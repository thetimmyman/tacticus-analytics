import { Panel } from '@tacticus/ui-kit'
import type { MyAttack } from '@/app/lib/war/my-attacks'
import { battleNumber } from '../_components/BattleDetails'

const percent = new Intl.NumberFormat('en-US', {
  style: 'percent',
  maximumFractionDigits: 1
})

type RecordProps = {
  attacks: MyAttack[]
  onInspect: (attack: MyAttack) => void
}
function LatestAttacks({ attacks, onInspect }: RecordProps) {
  const recent = attacks.slice(0, 6)
  const high = Math.max(1, ...recent.map((a) => a.score ?? 0))
  return (
    <div
      role="group"
      aria-label="Latest results, newest first"
      className="hidden @min-[54rem]/record:block"
    >
      <p className="mb-1 font-mono text-micro font-semibold uppercase tracking-[0.08em] text-secondary-wh40k">
        Latest results · newest first
      </p>
      <div className="flex gap-1.5">
        {recent.map((attack) => {
          const won = attack.outcome === 'win'
          const lost = attack.outcome === 'loss'
          const outcome = won ? 'Win' : lost ? 'Loss' : 'Unknown'
          return (
            <button
              type="button"
              key={attack.id}
              aria-haspopup="dialog"
              onClick={() => onInspect(attack)}
              className="relative isolate flex min-h-12 w-16 flex-col items-center justify-center overflow-hidden rounded-lg border border-(--card-border) bg-(--card-bg) text-xs font-semibold tabular-nums hover:border-(--accent)"
            >
              <span
                aria-hidden="true"
                className="absolute inset-x-0 bottom-0 -z-10 bg-(--accent) opacity-10"
                style={{ height: (100 * (attack.score ?? 0)) / high + '%' }}
              />
              <span className="sr-only">
                Review{' '}
                {attack.defenderName ?? attack.opponentGuildName ?? 'attack'}{' '}
                ·{' '}
              </span>
              <span>{outcome}</span>
              <span className="font-mono">
                {battleNumber(attack.score)}
                <span className="sr-only">
                  {attack.score == null ? ' Score unavailable' : ' pts'}
                </span>
              </span>
              <span
                aria-hidden="true"
                className={
                  'absolute inset-x-0 bottom-0 h-0.5 ' +
                  (won
                    ? 'bg-(--success)'
                    : lost
                      ? 'bg-(--danger)'
                      : 'bg-(--card-border)')
                }
              />
            </button>
          )
        })}
      </div>
    </div>
  )
}

export function AttackRecord({ attacks, onInspect }: RecordProps) {
  const wins = attacks.filter((attack) => attack.outcome === 'win').length
  const losses = attacks.filter((attack) => attack.outcome === 'loss').length
  const results = wins + losses
  const scores = attacks.flatMap((attack) =>
    attack.score == null ? [] : [attack.score]
  )
  const rate = results ? wins / results : null
  const unknown = attacks.length - results
  return (
    <Panel
      aria-label="Attack record"
      className="@container/record bg-linear-to-r from-[color-mix(in_srgb,var(--accent)_9%,transparent)] to-transparent"
    >
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 text-primary-wh40k sm:gap-x-5">
        <div className="relative grid size-[4.25rem] shrink-0 place-items-center rounded-full font-mono text-sm font-bold tracking-tight tabular-nums sm:size-20 sm:text-base">
          <svg
            aria-hidden="true"
            viewBox="0 0 72 72"
            className="absolute inset-0 size-full -rotate-90 fill-none"
            strokeWidth="6"
          >
            <circle cx="36" cy="36" r="32" stroke="var(--card-border)" />
            {rate != null && rate > 0 && (
              <circle
                cx="36"
                cy="36"
                r="32"
                pathLength={100}
                stroke="var(--accent)"
                strokeDasharray={rate * 100 + ' 100'}
              />
            )}
          </svg>
          {rate == null ? '—' : percent.format(rate)}
        </div>
        <div className="min-w-0 flex-1 basis-40">
          <h2 className="text-sm font-semibold">
            {results ? 'Win rate · known results' : 'No known results'}
          </h2>
          <p className="mt-1 text-sm tabular-nums">
            {wins} {wins === 1 ? 'win' : 'wins'} · {losses}{' '}
            {losses === 1 ? 'loss' : 'losses'}
            {unknown > 0 ? ' · ' + unknown + ' unknown' : ''}
          </p>
          <p className="mt-0.5 text-xs text-secondary-wh40k">
            Across {attacks.length} loaded{' '}
            {attacks.length === 1 ? 'attack' : 'attacks'}
          </p>
        </div>
        <LatestAttacks attacks={attacks} onInspect={onInspect} />
        <div className="flex w-full flex-wrap items-baseline gap-x-2 border-t border-(--card-border) pt-2 sm:block sm:w-auto sm:border-t-0 sm:border-l sm:pt-0 sm:pl-5 sm:text-right">
          <p className="font-mono text-micro font-semibold uppercase tracking-[0.08em] text-secondary-wh40k">
            Known points
          </p>
          <p className="mt-0.5 font-mono text-base font-bold tabular-nums sm:text-xl">
            {scores.length
              ? battleNumber(scores.reduce((sum, n) => sum + n, 0))
              : '—'}
          </p>
          <p className="ml-auto text-xs text-secondary-wh40k">
            {scores.length} of {attacks.length} with scores
          </p>
        </div>
      </div>
    </Panel>
  )
}

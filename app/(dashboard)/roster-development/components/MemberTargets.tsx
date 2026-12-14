import { useId } from 'react'
import { Check, ChevronDown, CircleDashed } from 'lucide-react'
import { ModalShell } from '@/app/components/ui/ModalShell'
import { BossPortrait } from '@/app/components/ui/BossPortrait'
import { MemberName } from './MemberScores'
import {
  ScoreDisplay,
  SOURCE_BADGES,
  StatusBadge,
  rosterLabel,
  type MemberGapData,
  type MemberGapsResponse
} from './member-gap-analysis-shared'

export function MemberTargets({
  report,
  member,
  coach,
  onClose
}: {
  report: MemberGapsResponse
  member: MemberGapData
  coach: boolean
  onClose: () => void
}) {
  const id = useId()
  const targets = [...member.target_scores].sort(
    (a, b) =>
      (coach
        ? Number(b.status === 'strong') - Number(a.status === 'strong')
        : 0) ||
      a.score - b.score ||
      a.target_name.localeCompare(b.target_name)
  )
  return (
    <ModalShell titleId={id} onClose={onClose} size="md">
      <header>
        <div className="text-xs font-medium text-secondary-wh40k">
          Season {report.season} · {rosterLabel(member)}
        </div>
        <h2 id={id} className="text-lg font-bold wrap-anywhere">
          Targets for {member.display_name}
        </h2>
      </header>
      <div className="flex min-w-0 flex-wrap items-center justify-between gap-x-2 gap-y-1 border-y border-(--card-border) py-1 text-sm">
        <StatusBadge status={member.status} />
        <ScoreDisplay score={member.overall_score} />
        <MemberName member={member} report={report} />
      </div>
      <p className="text-sm text-secondary-wh40k">
        {coach
          ? 'Strong targets come first so you can see what it takes to reach Optimal.'
          : 'Lowest scores first. Open a target to see each unit’s checks.'}{' '}
        The overall score averages all {targets.length}{' '}
        {targets.length === 1 ? 'target' : 'targets'}.
      </p>
      <div className="grid gap-2">
        {targets.map((target, index) => {
          const highlighted = coach && target.status === 'strong'
          return (
            <details
              key={target.target_id}
              open={index === 0}
              className={
                'group min-w-0 rounded-lg border ' +
                (highlighted ? 'border-(--accent)' : 'border-(--card-border)')
              }
            >
              <summary className="grid min-h-14 cursor-pointer list-none grid-cols-[auto_minmax(0,1fr)_auto_auto] items-center gap-2 rounded-lg p-2.5 hover:bg-(--hover-bg)">
                <span aria-hidden>
                  <BossPortrait size="small" bossName={target.target_name} />
                </span>
                <span className="grid min-w-0 gap-0.5 wrap-anywhere">
                  <strong className="text-sm">{target.target_name}</strong>
                  <span className="text-xs text-secondary-wh40k">
                    {SOURCE_BADGES[target.source]}
                    {target.source === 'global_thresholds' &&
                    report.benchmark_stage
                      ? ' · ' + report.benchmark_stage
                      : ''}
                  </span>
                  <StatusBadge status={target.status} />
                </span>
                <ScoreDisplay score={target.score} />
                <ChevronDown
                  aria-hidden
                  className="size-4 group-open:rotate-180"
                />
              </summary>
              <div className="border-t border-(--card-border) p-2.5">
                {target.details ? (
                  <>
                    <p className="mb-2 text-xs tabular-nums text-secondary-wh40k">
                      {target.details.passing} passed · {target.details.failing}{' '}
                      below target · {target.details.missing} missing
                    </p>
                    <ul className="grid gap-2 text-sm">
                      {[...target.details.details]
                        .sort((a, b) => Number(a.passes) - Number(b.passes))
                        .map((item) => (
                          <li
                            key={item.heroName}
                            className="grid grid-cols-[auto_minmax(0,1fr)] items-start gap-x-2 wrap-anywhere"
                          >
                            {item.passes ? (
                              <Check
                                className="mt-0.5 size-4 text-(--success)"
                                aria-hidden
                              />
                            ) : (
                              <CircleDashed
                                aria-hidden
                                className="mt-0.5 size-4 text-(--accent)"
                              />
                            )}
                            <span className="flex min-w-0 flex-wrap justify-between gap-x-3">
                              <strong className="font-medium">
                                {item.heroName}
                              </strong>
                              <span className="text-secondary-wh40k">
                                {item.passes
                                  ? 'Passed'
                                  : item.reason || 'Below target'}
                              </span>
                            </span>
                          </li>
                        ))}
                    </ul>
                  </>
                ) : (
                  <p className="text-sm text-secondary-wh40k">
                    Unit checks are unavailable for this target.
                  </p>
                )}
              </div>
            </details>
          )
        })}
      </div>
    </ModalShell>
  )
}

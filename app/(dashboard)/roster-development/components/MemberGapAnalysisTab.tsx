'use client'
import { useState, type Dispatch, type SetStateAction } from 'react'
import { RefreshCw, SlidersHorizontal } from 'lucide-react'
import { Button, EmptyState, Panel } from '@tacticus/ui-kit'
import { useMemberLabels } from '@/app/hooks/useMemberLabels'
import { MemberTargets } from './MemberTargets'
import { MemberScores } from './MemberScores'
import { MemberGapAnalysisScoringSettings } from './MemberGapAnalysisScoringSettings'
import { useMemberReport } from './useMemberReport'
import { field, RosterAccessError } from './roster-development-model'
import {
  STATUS,
  statuses,
  SOURCE_LABELS,
  type StatusFilter,
  type RuleDraft,
  type MemberGapsResponse
} from './member-gap-analysis-shared'

function ScoringSummary({ report }: { report: MemberGapsResponse }) {
  const { tiers, active_source: source, targets_analyzed: targets } = report
  const heading = source
    ? SOURCE_LABELS[source] +
      (report.benchmark_stage ? ' · ' + report.benchmark_stage : '')
    : 'No targets'
  return (
    <details className="min-w-0 rounded-lg border border-(--card-border) bg-(--card-bg) text-sm">
      <summary className="min-h-11 cursor-pointer px-(--kit-pad) py-3 leading-5 text-primary-wh40k">
        <strong>{heading}</strong>
        {targets.length
          ? ' · ' +
            targets.length +
            (targets.length === 1 ? ' target' : ' targets')
          : ''}
        <span className="ml-2 text-xs text-secondary-wh40k max-sm:sr-only">
          {' '}
          Scoring guide
        </span>
      </summary>
      <div className="grid gap-3 px-(--kit-pad) pb-(--kit-pad) text-sm text-secondary-wh40k lg:grid-cols-2">
        <div className="space-y-2">
          <p>
            Each target scores the share of units that pass. A member’s score
            averages their target percentages. Guild comparisons average
            recorded differences across encounters in Season {report.season}.
          </p>
          {source === 'playbook' ? (
            <p>
              Current rosters use the rank and active or passive ability checks
              in the available playbooks.
            </p>
          ) : source === 'global_thresholds' ? (
            <p>
              Current rosters use the top P90 main-boss lineup with at least 30
              attacks at this stage in Season {report.season}. Machines use
              ability levels. Heroes also need the required rank.
            </p>
          ) : (
            <p>
              Add requirements to a playbook or choose a stage with global
              benchmarks.
            </p>
          )}
        </div>
        <div className="space-y-2">
          {tiers && (
            <p className="font-medium text-primary-wh40k">
              Optimal ≥ {tiers.optimal}% · Strong ≥ {tiers.strong}% · Suitable ≥{' '}
              {tiers.suitable}% · Weak below {tiers.suitable}%
            </p>
          )}
          <p className="wrap-anywhere">
            {targets.map((target) => target.target_name).join(' · ')}
          </p>
        </div>
      </div>
    </details>
  )
}

export function MemberGapAnalysisTab({
  guildCode,
  season = '',
  draftState
}: {
  guildCode: string
  season?: string
  draftState?: [RuleDraft | null, Dispatch<SetStateAction<RuleDraft | null>>]
}) {
  const localDraft = useState<RuleDraft | null>(null)
  const [draft, setDraft] = draftState ?? localDraft
  const currentDraft = draft?.guild === guildCode ? draft : null
  const [coach, setCoach] = useState(false)
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState<StatusFilter>('all')
  const [selection, setSelection] = useState<{
    id: string
    guild: string
    season: string
  } | null>(null)
  const [settings, setSettings] = useState(false)
  const [saved, setSaved] = useState(false)
  const { labelFor } = useMemberLabels()
  const { data, isFetching, error, refetch } = useMemberReport(
    guildCode,
    season
  )
  const restricted = error instanceof RosterAccessError
  const report = restricted ? undefined : data
  const members = report?.members ?? []
  const current =
    selection && selection.guild === guildCode && selection.season === season
      ? members.find((m) => m.player_id === selection.id)
      : null
  const needle = search.toLowerCase().trim()
  const rows = members.filter(
    (m) =>
      (status === 'all' || m.status === status) &&
      (!needle ||
        [m.display_name, labelFor(m.display_name)].some((value) =>
          value.toLowerCase().includes(needle)
        ))
  )
  const strongCount = members.filter((m) =>
    m.target_scores.some((score) => score.status === 'strong')
  ).length
  const measured = members.filter((m) => m.overall_score !== null).length
  if (restricted)
    return (
      <EmptyState title="Officer access required">
        Check your current guild and sign-in.
      </EmptyState>
    )

  return (
    <div className="grid min-w-0 gap-(--kit-gap) text-sm text-primary-wh40k">
      <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
        <h2 className="text-base font-semibold">
          Member scores
          {report ? ' · ' + measured + ' of ' + members.length : ''}
        </h2>
        <div className="flex min-w-0 flex-wrap gap-2">
          <Button
            type="button"
            variant="outline"
            className="min-h-11 min-w-11 gap-2 text-sm max-sm:px-0"
            onClick={() => {
              setSaved(false)
              setSettings(true)
            }}
          >
            <SlidersHorizontal aria-hidden className="size-4 shrink-0" />
            <span className="max-sm:sr-only">
              {currentDraft ? 'Scoring draft' : 'Scoring rules'}
            </span>
          </Button>
          {report && (
            <Button
              type="button"
              variant="outline"
              className="size-11 min-h-11 shrink-0 p-0"
              aria-label="Refresh member scores"
              onClick={() => void refetch()}
              disabled={isFetching}
            >
              <RefreshCw
                aria-hidden
                className={
                  'size-4 shrink-0 ' +
                  (isFetching ? 'motion-safe:animate-spin' : '')
                }
              />
            </Button>
          )}
        </div>
      </div>
      {saved && (
        <p role="status">
          Scoring rules saved.{isFetching ? ' Updating scores…' : ''}
        </p>
      )}
      {currentDraft && (
        <p role="status" className="text-xs text-secondary-wh40k">
          Unsaved scoring changes stay in this page until you leave it.
        </p>
      )}
      {settings && (
        <MemberGapAnalysisScoringSettings
          guild={guildCode}
          draft={currentDraft}
          onDraft={setDraft}
          onClose={() => setSettings(false)}
          onSaved={() => {
            setDraft(null)
            setSaved(true)
            setSettings(false)
          }}
        />
      )}
      {!report ? (
        error ? (
          <EmptyState
            title="Couldn’t load member scores"
            action={
              <Button
                className="min-h-11"
                disabled={isFetching}
                onClick={() => void refetch()}
              >
                Try again
              </Button>
            }
          >
            You can still review scoring rules.
          </EmptyState>
        ) : (
          <Panel>
            <p
              role="status"
              className="flex items-center gap-2 text-secondary-wh40k"
            >
              <RefreshCw
                className="size-4 motion-safe:animate-spin"
                aria-hidden
              />
              Checking current rosters against boss targets…
            </p>
          </Panel>
        )
      ) : (
        <>
          {error && (
            <p role="alert">
              Refresh failed. The previous scores are still visible.
            </p>
          )}
          {report.performance_unavailable && (
            <p role="status">
              Guild comparisons are unavailable. Refresh to try again.
            </p>
          )}
          <ScoringSummary report={report} />
          {!members.length ? (
            <EmptyState title="No guild members yet" />
          ) : (
            <>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="search"
                  value={search}
                  aria-label="Search members"
                  placeholder="Search members"
                  onChange={(event) => setSearch(event.target.value)}
                  className={field + ' flex-1 basis-28 max-sm:px-2'}
                />
                <select
                  aria-label="Filter by status"
                  value={status}
                  className={field + ' w-36 max-sm:px-2 sm:w-auto'}
                  onChange={(event) =>
                    setStatus(event.target.value as StatusFilter)
                  }
                >
                  <option value="all">All ({members.length})</option>
                  {statuses.map((value) => (
                    <option key={value} value={value}>
                      {STATUS[value].label} (
                      {members.filter((m) => m.status === value).length})
                    </option>
                  ))}
                </select>
                <button
                  role="switch"
                  type="button"
                  aria-checked={coach}
                  onClick={() => setCoach(!coach)}
                  className="flex min-h-11 items-center gap-2 rounded-lg px-2 text-sm font-medium hover:bg-(--hover-bg)"
                >
                  <span
                    aria-hidden
                    className={
                      'flex h-5 w-9 shrink-0 items-center rounded-full border p-0.5 ' +
                      (coach
                        ? 'justify-end border-(--accent) bg-(--accent)'
                        : 'border-(--text-secondary) bg-(--bg-secondary)')
                    }
                  >
                    <span
                      className={
                        'size-3.5 rounded-full ' +
                        (coach ? 'bg-(--on-accent)' : 'bg-(--text-secondary)')
                      }
                    />
                  </span>
                  Coach highlight
                </button>
                <span role="status" className="text-xs text-secondary-wh40k">
                  {rows.length} of {members.length} members
                </span>
              </div>
              {coach && (
                <p role="status" className="text-sm text-secondary-wh40k">
                  {strongCount}{' '}
                  {strongCount === 1 ? 'member has' : 'members have'} Strong
                  targets. Open a highlighted row to review the remaining
                  checks.
                </p>
              )}
              {rows.length ? (
                <MemberScores
                  report={report}
                  rows={rows}
                  coach={coach}
                  inspect={(member) =>
                    setSelection({
                      id: member.player_id,
                      guild: guildCode,
                      season
                    })
                  }
                />
              ) : (
                <EmptyState
                  title="No members match"
                  action={
                    <Button
                      variant="outline"
                      className="min-h-11"
                      onClick={() => {
                        setStatus('all')
                        setSearch('')
                      }}
                    >
                      Clear filters
                    </Button>
                  }
                />
              )}
              {current && (
                <MemberTargets
                  member={current}
                  report={report}
                  coach={coach}
                  onClose={() => setSelection(null)}
                />
              )}
            </>
          )}
        </>
      )}
    </div>
  )
}

import { ArrowDown, ArrowRight, Users } from 'lucide-react'
import Link from 'next/link'
import { Panel, Stat } from '@tacticus/ui-kit'
import { BossPortrait } from '@/app/components/ui/BossPortrait'
import { getBossDisplayName } from '@/app/lib/resolvers/boss-identity'
import {
  smallLink,
  type RosterReport,
  type Selection
} from './roster-development-model'

export function RosterSample({
  report,
  showJump
}: {
  report: RosterReport
  showJump: boolean
}) {
  const { summary: s } = report
  const single = report.coverage_by_boss.reduce(
    (sum, b) => sum + b.teams_available,
    0
  )
  const unavailable = s.members_with_api_key - s.members_with_roster
  return (
    <Panel aria-label="Roster sample" flush>
      <div className="grid grid-cols-2 items-center gap-x-4 gap-y-2 px-(--kit-pad) py-2 sm:grid-cols-4">
        <div>
          <Stat
            size="lg"
            value={s.members_with_roster + ' / ' + s.members_total}
            label="Rosters read"
          />
          <div
            aria-hidden
            className="mt-1 h-1 w-full max-w-40 overflow-hidden rounded-full bg-(--card-border)"
          >
            <div
              className="h-full rounded-full bg-(--accent)"
              style={{ width: s.roster_coverage_pct + '%' }}
            />
          </div>
        </div>
        <Stat size="lg" value={s.hero_count} label="Unique units" />
        <Stat
          size="lg"
          value={s.meta_teams_analyzed ? s.missing_heroes : '—'}
          label="Missing units"
        />
        {showJump && s.meta_teams_analyzed > 0 ? (
          <button
            type="button"
            onClick={() => {
              const list = document.getElementById('roster-coverage')
              list?.focus({ preventScroll: true })
              list?.scrollIntoView({ block: 'start' })
            }}
            className="flex min-h-11 min-w-0 items-center justify-between gap-1 rounded-md text-left hover:bg-(--hover-bg)"
          >
            <span className="grid min-w-0 gap-0.5">
              <span className="font-mono text-micro font-semibold uppercase tracking-[0.09em] text-secondary-wh40k">
                On one roster
              </span>
              <strong className="font-mono text-base tabular-nums text-primary-wh40k sm:text-xl">
                {single + ' / ' + s.meta_teams_analyzed}
              </strong>
            </span>
            <span className="inline-flex items-center gap-1 text-xs font-semibold text-(--accent)">
              <span className="max-lg:sr-only">Coverage by boss</span>
              <ArrowDown aria-hidden className="size-4 shrink-0" />
            </span>
          </button>
        ) : (
          <Stat
            size="lg"
            value={
              s.meta_teams_analyzed
                ? single + ' / ' + s.meta_teams_analyzed
                : '—'
            }
            label="On one roster"
          />
        )}
      </div>
      {s.partial_roster && (
        <div className="flex flex-wrap items-center justify-between gap-x-3 border-t border-(--card-border) bg-(--bg-secondary) px-(--kit-pad) text-xs text-secondary-wh40k">
          <p className="min-w-0 flex-1 basis-40 py-1.5 wrap-anywhere">
            <strong className="text-primary-wh40k">Partial sample</strong> ·{' '}
            {s.members_with_api_key} linked
            {unavailable > 0 ? ' · ' + unavailable + ' unread' : ''}. Missing
            units may be on other rosters.
          </p>
          <Link
            className={smallLink + ' min-w-11 text-xs'}
            href="/guild-management/members"
          >
            <Users className="size-4" aria-hidden />
            <span className="max-sm:sr-only">Members</span>
          </Link>
        </div>
      )}
    </Panel>
  )
}

export function RosterCoverage({
  report,
  onOpen
}: {
  report: RosterReport
  onOpen: (selection: Selection) => void
}) {
  return (
    <Panel
      headingLevel={2}
      title="Coverage by boss"
      id="roster-coverage"
      tabIndex={-1}
      className="scroll-mt-24"
      meta="Lowest coverage first"
      flush
    >
      <div className="flex flex-wrap gap-x-4 gap-y-1 px-(--kit-pad) py-2 text-xs text-secondary-wh40k">
        <span className="inline-flex items-center gap-1.5">
          <span aria-hidden className="size-2.5 rounded-full bg-(--accent)" />
          One roster
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span aria-hidden className="size-2.5 rounded-xs" style={stripe} />
          Split
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span
            aria-hidden
            className="size-2.5 rounded-xs bg-(--card-border)"
          />
          Missing
        </span>
      </div>
      <ul className="divide-y divide-(--card-border)">
        {report.coverage_by_boss.map((row) => {
          const boss = getBossDisplayName(row.boss_type)
          const split = row.teams_covered - row.teams_available
          const missing = row.teams_analyzed - row.teams_covered
          return (
            <li key={row.boss_type}>
              <button
                type="button"
                data-roster-boss={row.boss_type}
                onClick={() => onOpen({ boss: row.boss_type })}
                className="grid min-h-14 w-full grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-2 px-(--kit-pad) py-2 text-left text-primary-wh40k hover:bg-(--hover-bg) focus-visible:-outline-offset-4"
              >
                <span aria-hidden>
                  <BossPortrait size="small" bossName={row.boss_type} />
                </span>
                <span className="grid min-w-0 gap-1">
                  <span className="flex flex-wrap justify-between gap-x-2 text-sm font-semibold wrap-anywhere">
                    <span>
                      <span className="sr-only">See lineups for </span>
                      {boss}
                    </span>
                    <span className="tabular-nums">
                      {row.teams_available} / {row.teams_analyzed}
                    </span>
                  </span>
                  <span
                    aria-hidden
                    className="flex h-1.5 gap-0.5 overflow-hidden rounded-full"
                  >
                    {Array.from({ length: row.teams_analyzed }, (_, index) => (
                      <span
                        key={index}
                        className={
                          'flex-1 ' +
                          (index < row.teams_available
                            ? 'bg-(--accent)'
                            : 'bg-(--card-border)')
                        }
                        style={
                          index >= row.teams_available &&
                          index < row.teams_covered
                            ? stripe
                            : undefined
                        }
                      />
                    ))}
                  </span>
                  <span className="text-xs tabular-nums text-secondary-wh40k">
                    {row.coverage_pct}% complete · {split} split · {missing}{' '}
                    missing
                  </span>
                </span>
                <ArrowRight
                  aria-hidden
                  className="size-4 text-secondary-wh40k"
                />
              </button>
            </li>
          )
        })}
      </ul>
    </Panel>
  )
}
const stripe = {
  background:
    'repeating-linear-gradient(-45deg,var(--text-secondary) 0 2px,var(--card-bg) 2px 4px)'
}

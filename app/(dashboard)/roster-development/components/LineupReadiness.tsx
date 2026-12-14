import { useState } from 'react'
import Link from 'next/link'
import {
  ArrowUpRight,
  CheckCircle2,
  Split,
  CircleDashed,
  X
} from 'lucide-react'
import { Button, EmptyState, Panel, Stat } from '@tacticus/ui-kit'
import { getBossDisplayName } from '@/app/lib/resolvers/boss-identity'
import { parseTeamComposition } from '@/app/lib/meta/team-coverage'
import type { TeamRecommendation } from '@/app/lib/roster-development/analysis'
import { UnitBadge } from './UnitPriorities'
import {
  field,
  damage,
  smallLink,
  type RosterReport,
  type Selection
} from './roster-development-model'

function Readiness({ row }: { row: TeamRecommendation }) {
  const complete = row.complete_rosters > 0
  const missing = row.missing_units.length
  const Icon = complete ? CheckCircle2 : missing ? CircleDashed : Split
  const label = complete
    ? row.complete_rosters === 1
      ? '1 complete roster'
      : row.complete_rosters + ' complete rosters'
    : missing
      ? 'Missing units'
      : 'Split ownership'
  return (
    <div className="grid min-w-0 content-start gap-1 text-xs wrap-anywhere text-secondary-wh40k">
      <strong className="inline-flex items-center gap-1.5 text-sm text-primary-wh40k">
        <Icon
          className={
            'size-4 shrink-0 ' +
            (complete ? 'text-(--success)' : 'text-(--accent)')
          }
          aria-hidden
        />
        {label}
      </strong>
      {!complete && (
        <span>
          Closest member needs {row.fewest_missing}{' '}
          {row.fewest_missing === 1 ? 'unit' : 'units'}
        </span>
      )}
      {missing > 0 && (
        <span>Missing across rosters · {row.missing_units.join(', ')}</span>
      )}
    </div>
  )
}

function Lineup({
  row,
  type,
  report
}: {
  row: TeamRecommendation
  type: string
  report: RosterReport
}) {
  const boss = getBossDisplayName(type)
  const stage =
    row.rarity_set ||
    [row.rarity, row.set_num].filter((v) => v != null).join(' ')
  const prime = row.sub_boss_name ? getBossDisplayName(row.sub_boss_name) : ''
  const encounter = row.encounter_index
    ? 'Prime ' +
      row.encounter_index +
      (prime && prime !== boss ? ' · ' + prime : '')
    : 'Main boss'
  const url = new URLSearchParams({ boss: type, season: report.season || '' })
  if (row.rarity_set) url.set('rarity', row.rarity_set)
  const { units, mow } = parseTeamComposition(row.composition)
  return (
    <li className="grid min-w-0 items-center gap-x-6 gap-y-2.5 p-(--kit-pad) text-sm text-primary-wh40k md:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)] xl:grid-cols-[minmax(0,1.6fr)_minmax(0,0.85fr)_minmax(0,1fr)_auto]">
      <div className="grid min-w-0 gap-2 wrap-anywhere">
        <div className="flex flex-wrap items-baseline gap-x-2">
          <h3 className="font-semibold">
            {stage && <span className="mr-1.5 text-(--accent)">{stage}</span>}
            {boss}
          </h3>
          <span className="text-xs text-secondary-wh40k">{encounter}</span>
        </div>
        <ul className="flex flex-wrap gap-1.5" aria-label={boss + ' lineup'}>
          {units.map((unit) => (
            <li
              key={(mow === unit ? 'machine-' : 'hero-') + unit}
              title={unit}
              className={
                'inline-flex items-center gap-1 rounded-lg ' +
                (row.missing_units.includes(unit)
                  ? 'ring-2 ring-(--accent)'
                  : '')
              }
            >
              {mow === unit && <span aria-hidden>+</span>}
              <UnitBadge unit={unit} icons={report.hero_icons} />
            </li>
          ))}
        </ul>
        <p className="text-xs text-secondary-wh40k">{row.composition}</p>
      </div>
      <Readiness row={row} />
      <div className="flex min-w-0 flex-wrap justify-between gap-2.5">
        <Stat label="P90" value={damage(row.damage_p90)} />
        <Stat label="Average" value={damage(row.damage_avg)} />
        <Stat label="Attacks" value={damage(row.attack_count)} />
      </div>
      <Link
        href={'/meta-atlas?' + url}
        prefetch={false}
        className={
          smallLink +
          ' justify-self-start bg-(--hover-bg) px-3 md:justify-self-end'
        }
      >
        Meta Atlas
        <span className="sr-only">
          {' '}
          for {boss} {stage} · {encounter} · {row.composition}
        </span>
        <ArrowUpRight aria-hidden className="size-4" />
      </Link>
    </li>
  )
}

export function LineupReadiness({
  report,
  selection,
  onSelection
}: {
  report: RosterReport
  selection: Selection
  onSelection: (next: Selection) => void
}) {
  const [view, setView] = useState('all')
  const [limit, setLimit] = useState(20)
  const bosses = report.recommendations_by_boss
  const { unit, boss } = selection
  const all = bosses.flatMap((group) =>
    group.lineups.map((row, index) => ({ row, type: group.boss_type, index }))
  )
  const matches = all.filter(({ type, row }) => {
    if (boss && boss !== type) return false
    if (unit && !parseTeamComposition(row.composition).units.includes(unit))
      return false
    if (view === 'complete') return row.complete_rosters > 0
    if (view === 'split')
      return row.complete_rosters === 0 && row.missing_units.length === 0
    if (view === 'missing') return row.missing_units.length > 0
    if (view === 'close')
      return row.fewest_missing === 1 || row.fewest_missing === 2
    return true
  })
  function reset() {
    setView('all')
    setLimit(20)
    onSelection({})
  }
  return (
    <Panel
      title="Lineups"
      headingLevel={2}
      flush
      meta="A complete roster owns every unit. Check levels and upgrades before fielding a team."
    >
      <div className="grid min-w-0 items-center gap-2 border-b border-(--card-border) p-(--kit-pad) sm:grid-cols-2 lg:flex lg:flex-wrap">
        <select
          value={boss || ''}
          aria-label="Filter by boss"
          className={field}
          onChange={(event) => {
            setLimit(20)
            onSelection({ unit, boss: event.target.value })
          }}
        >
          <option value="">All bosses</option>
          {boss && !bosses.some((b) => b.boss_type === boss) && (
            <option value={boss}>Unavailable boss</option>
          )}
          {bosses.map((b) => (
            <option value={b.boss_type} key={b.boss_type}>
              {getBossDisplayName(b.boss_type)}
            </option>
          ))}
        </select>
        <select
          value={view}
          aria-label="Filter by ownership"
          className={field}
          onChange={(event) => {
            setView(event.target.value)
            setLimit(20)
          }}
        >
          <option value="all">All lineups</option>
          <option value="complete">Complete on one roster</option>
          <option value="split">Split across members</option>
          <option value="missing">Units missing</option>
          <option value="close">One or two units away</option>
        </select>
        {unit && (
          <button
            type="button"
            aria-label={'Remove unit filter ' + unit}
            onClick={() => {
              setLimit(20)
              onSelection({ boss })
            }}
            className="flex min-h-11 min-w-0 max-w-full items-center justify-between gap-2 rounded-lg border border-(--accent) bg-(--hover-bg) px-3 text-sm wrap-anywhere text-primary-wh40k"
          >
            {unit}
            <X aria-hidden className="size-4 shrink-0" />
          </button>
        )}
        <div
          role="status"
          className="min-w-0 text-xs tabular-nums text-secondary-wh40k lg:ml-auto"
        >
          {matches.length} of {all.length} lineups
        </div>
      </div>
      {matches.length ? (
        <>
          <ul className="divide-y divide-(--card-border)">
            {matches.slice(0, limit).map(({ row, type, index }) => (
              <Lineup
                report={report}
                type={type}
                row={row}
                key={type + '-' + index}
              />
            ))}
          </ul>
          {matches.length > limit && (
            <div className="border-t border-(--card-border) p-(--kit-pad) text-center">
              <Button
                variant="outline"
                className="min-h-11 text-sm"
                onClick={() => setLimit(limit + 20)}
              >
                Show {Math.min(matches.length - limit, 20)} more
              </Button>
            </div>
          )}
        </>
      ) : (
        <EmptyState
          title="No lineups match"
          action={
            <Button variant="outline" className="min-h-11" onClick={reset}>
              Clear filters
            </Button>
          }
        >
          Try a different boss or ownership filter.
        </EmptyState>
      )}
    </Panel>
  )
}

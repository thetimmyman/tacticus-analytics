'use client'

import { ArrowUpRight } from 'lucide-react'
import type { RecommendedTeam } from '@tacticus/app-core/meta-analysis.types'
import {
  Button,
  DataTable,
  EmptyState,
  Panel,
  type DataTableColumn
} from '@tacticus/ui-kit'
import { BossPortrait } from '@/app/components/ui/BossPortrait'
import { getBossDisplayName } from '@/app/lib/resolvers/boss-identity'
import { SKELETON_ROW_IDS } from '../_constants'
import type { MetaAnalysisSource } from '../_types'
import {
  inCategories,
  nameForEncounter,
  reportedCount
} from '../_utils/analysis'
import {
  Category,
  Damage,
  Stability,
  Measures,
  TeamLineup,
  measured
} from './TeamMeasures'

export interface RecommendedTeamsPanelProps {
  recommendedTeams: RecommendedTeam[]
  recommendedLoading: boolean
  levelFilter: string
  selectedMetaTeams: Set<string>
  source?: MetaAnalysisSource | null
  onRetry?: () => void
  onOpen?: (team: RecommendedTeam) => void
  onReset?: () => void
}
function PickTarget({
  team,
  open
}: {
  team: RecommendedTeam
  open?: RecommendedTeamsPanelProps['onOpen']
}) {
  const name = getBossDisplayName(team.bossName)
  const role = nameForEncounter(team.encounterId ?? 0)
  const content = (
    <>
      <span aria-hidden>
        <BossPortrait bossName={name} lookupName={team.bossName} size="small" />
      </span>
      <span className="min-w-0">
        <span className="block text-sm font-semibold whitespace-normal wrap-anywhere">
          {team.levelString} {name}{' '}
        </span>
        <span className="inline-flex items-center gap-1 text-xs font-medium text-secondary-wh40k">
          {role}
          {open && <ArrowUpRight aria-hidden className="size-3.5" />}
        </span>
      </span>
    </>
  )
  const base =
    'flex min-h-11 min-w-0 items-center gap-2 rounded-lg text-left text-primary-wh40k'
  return open ? (
    <button
      type="button"
      className={base + ' w-full pr-1 hover:inset-ring-1'}
      onClick={() => open(team)}
      data-encounter={team.levelString + '-' + (team.encounterId ?? 0)}
    >
      {content}
      <span className="sr-only">Explore lineups</span>
    </button>
  ) : (
    <div className={base}>{content}</div>
  )
}

export function RecommendedTeamsPanel({
  recommendedTeams,
  recommendedLoading,
  levelFilter,
  selectedMetaTeams,
  source,
  onRetry,
  onOpen,
  onReset
}: RecommendedTeamsPanelProps) {
  const rows = recommendedTeams.filter(
    (team) =>
      (levelFilter === 'all' || team.levelString === levelFilter) &&
      inCategories(team.composition, selectedMetaTeams)
  )
  const failed = source === 'fallback-error'
  const disabled = source === 'fallback-disabled'
  const columns: DataTableColumn<RecommendedTeam>[] = [
    {
      key: 'boss',
      header: 'Boss',
      sortable: false,
      rowHeader: true,
      className: 'min-w-40 max-w-52',
      render: (team) => <PickTarget team={team} open={onOpen} />
    },
    {
      key: 'category',
      header: 'Category',
      sortable: false,
      className: 'min-w-20 max-w-32',
      render: (team) => <Category team={team.composition} />
    },
    {
      key: 'lineup',
      header: 'Team Composition',
      sortable: false,
      className: 'min-w-56 max-w-80',
      render: (team) => <TeamLineup team={team.composition} />
    },
    {
      key: 'attacks',
      header: 'Battles',
      sortable: false,
      align: 'right',
      render: (team) => measured(team.composition.battlesCount)
    },
    {
      key: 'damage',
      header: 'Avg Damage',
      headerTitle: 'Average damage and 90th percentile',
      sortable: false,
      align: 'right',
      render: (team) => <Damage team={team.composition} />
    },
    {
      key: 'stability',
      header: 'Stability',
      sortable: false,
      align: 'right',
      render: (team) => <Stability team={team.composition} />
    },
    {
      key: 'players',
      header: 'Players',
      sortable: false,
      align: 'right',
      render: (team) => measured(reportedCount(team.composition, 'players'))
    },
    {
      key: 'guilds',
      header: 'Guilds',
      sortable: false,
      align: 'right',
      render: (team) => measured(reportedCount(team.composition, 'guilds'))
    }
  ]
  const retry = onRetry && (
    <Button
      type="button"
      variant="outline"
      className="min-h-11 text-sm"
      disabled={recommendedLoading}
      onClick={onRetry}
    >
      Retry
    </Button>
  )
  const blank = (
    <EmptyState
      title={
        recommendedTeams.length
          ? 'No picks match these filters'
          : 'No recommended teams found'
      }
    >
      <span className="block">
        {recommendedTeams.length
          ? 'Choose another stage or clear the selected categories.'
          : 'Try another season or change the rarity and stage filters.'}
      </span>
      {onReset && (
        <Button
          type="button"
          variant="outline"
          className="mt-2 min-h-11 text-sm"
          onClick={onReset}
        >
          Reset filters
        </Button>
      )}
    </EmptyState>
  )
  const loading = recommendedLoading && !recommendedTeams.length
  return (
    <Panel
      flush
      title="Season picks"
      headingLevel={2}
      meta={
        loading
          ? 'Finding teams…'
          : rows.length
            ? rows.length +
              ' of ' +
              recommendedTeams.length +
              ' encounters · Open a boss or prime to compare lineups.'
            : undefined
      }
      footer={
        !!rows.length &&
        'Each pick leads its encounter by 90th percentile damage (P90). A dash means the source did not report that measure.'
      }
    >
      {failed && !loading && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-2 p-(--kit-pad) text-sm"
        >
          <p>
            {recommendedTeams.length
              ? 'Couldn’t refresh picks. Showing the last available results.'
              : 'Couldn’t load meta analysis right now. Try again.'}
          </p>
          {retry}
        </div>
      )}
      {loading ? (
        <div role="status" aria-label="Loading season picks">
          <DataTable
            aria-label="Season picks"
            density="compact"
            tableFrom="xl"
            stickyFirstColumn={false}
            columns={columns.map((col) => ({
              key: col.key,
              header: col.header,
              headerTitle: col.headerTitle,
              align: col.align,
              className: col.className,
              sortable: false,
              rowHeader: col.rowHeader,
              render: () => (
                <div
                  aria-hidden
                  className="my-2 h-6 rounded-md bg-(--bg-secondary) motion-safe:animate-pulse"
                />
              )
            }))}
            rows={SKELETON_ROW_IDS}
            rowKey={(row) => row}
            mobileCard={() => (
              <div
                aria-hidden
                className="h-32 rounded-lg bg-(--bg-secondary) motion-safe:animate-pulse"
              />
            )}
          />
        </div>
      ) : disabled ? (
        <EmptyState title="Meta analysis is currently disabled">
          Season picks will appear here when analysis is enabled.
        </EmptyState>
      ) : recommendedTeams.length ? (
        <DataTable
          aria-label="Season picks"
          empty={blank}
          rows={rows}
          columns={columns}
          density="compact"
          tableFrom="xl"
          stickyFirstColumn={false}
          rowKey={(row) =>
            [
              row.levelString,
              row.encounterId ?? 0,
              row.composition.compositionKey
            ].join('/')
          }
          rowClassName={(row) =>
            row.rarity === 'Mythic'
              ? 'border-l-2 border-l-orange-500 bg-orange-900/10'
              : 'border-l-2 border-l-cyan-400 bg-cyan-900/10'
          }
          mobileCard={(row) => (
            <article className="grid min-w-0 gap-2">
              <div className="flex min-w-0 flex-wrap items-center justify-between gap-x-2">
                <div className="min-w-0 flex-auto">
                  <PickTarget team={row} open={onOpen} />
                </div>
                <Category team={row.composition} />
              </div>
              <TeamLineup team={row.composition} />
              <Measures team={row.composition} />
            </article>
          )}
        />
      ) : (
        !failed && blank
      )}
    </Panel>
  )
}

'use client'
import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { Plus } from 'lucide-react'
import {
  Button,
  Panel,
  PageHeader,
  SegmentedToggle,
  Skeleton
} from '@tacticus/ui-kit'
import { useHeroCatalog } from '@/app/lib/catalogs'
import { usePlayerRoster } from '@/app/lib/hooks/shared'
import { useWarRoom } from './hooks/useWarRoom'
import MetaTeamTable from './MetaTeamTable'
import TeamFormDialog from './TeamFormDialog'
import WarRoomAnalytics from './WarRoomAnalytics'
import { SnapshotStatus } from './SnapshotStatus'
import MatchupsPanel from './MatchupsPanel'
import MyTeamsPanel from './MyTeamsPanel'
import { useMetaInsights } from './use-meta-insights'
import { warRoomCatalog } from './catalog'
import { buildRosterIndex, findRosterHero } from './roster-match'
import { teamsForSide, usageIndex } from './team-status'
import { useSharedActions } from './useSharedActions'
import type { WarSide } from './types'

const views = [
  { value: 'teams', label: 'Teams' },
  { value: 'mine', label: 'My teams' },
  { value: 'matchups', label: 'Matchups' },
  { value: 'analytics', label: 'Usage' }
] as const
type View = (typeof views)[number]['value']

type WarRoomClientProps = {
  canEdit: boolean
  raidSeason?: string | null
  showMatchups?: boolean
  initialDefense?: string
}
export default function WarRoomClient({
  canEdit,
  showMatchups = false,
  initialDefense,
  raidSeason = null
}: WarRoomClientProps) {
  const prefix = useId()
  const [selectedGuild, chooseGuild] = useState<string | null>(null)
  const [minRank, setMinRank] = useState(9)
  const [side, showSide] = useState<WarSide>('offense')
  const [view, showView] = useState<View>(showMatchups ? 'matchups' : 'teams')
  const room = useWarRoom(minRank, selectedGuild)
  const loading = room.isLoading || room.isPlaceholderData
  const previous = room.data
  const data = room.isPlaceholderData ? undefined : room.data
  const own = data?.isOwnGuild === true
  const switchingRank =
    room.isPlaceholderData &&
    selectedGuild === null &&
    previous?.isOwnGuild &&
    previous.minRankIndex != null &&
    previous.minRankIndex !== minRank
  const current = own || switchingRank ? view : 'teams'
  const options = previous?.guilds ?? []
  const guild = selectedGuild ?? data?.guildCode ?? previous?.ownGuildCode ?? ''
  const editable = canEdit && own && !!data?.guildCode && !room.error
  const actions = useSharedActions(
    editable ? (data?.guildCode ?? null) : null,
    showSide
  )
  const status = useRef<HTMLParagraphElement>(null)
  useEffect(() => {
    // The dialog opener may disappear after a delete, a role change or a filter match.
    if (
      actions.notice &&
      actions.editing === undefined &&
      document.activeElement === document.body
    )
      status.current?.focus()
  }, [actions.notice, actions.editing])
  const catalogQuery = useHeroCatalog()
  const baseCatalog = catalogQuery.data
  const retryCatalog =
    catalogQuery.isError || (baseCatalog && !baseCatalog.getAll().length)
      ? () => void catalogQuery.refetch()
      : undefined
  const catalog = useMemo(() => warRoomCatalog(baseCatalog), [baseCatalog])
  const roster = usePlayerRoster()
  const rosterIndex = useMemo(
    () =>
      buildRosterIndex([
        ...(roster.heroes ?? []),
        ...(roster.machinesOfWar ?? [])
      ]),
    [roster.heroes, roster.machinesOfWar]
  )
  const getHero = (unitId: string) =>
    findRosterHero(unitId, catalog, rosterIndex)
  const rosterStatus = roster.isLoading
    ? 'loading'
    : roster.error
      ? 'error'
      : 'ready'
  const insights = useMetaInsights()
  const snapshot = insights.data ?? null

  const bySide = useMemo(
    () => ({
      offense: teamsForSide(data?.teams ?? [], 'offense'),
      defense: teamsForSide(data?.teams ?? [], 'defense')
    }),
    [data?.teams]
  )
  const readinessById = useMemo(
    () => new Map((data?.readiness ?? []).map((r) => [r.team_id, r])),
    [data?.readiness]
  )
  const usedByUnit = useMemo(
    () => usageIndex(data?.myUsage ?? [], catalog),
    [data?.myUsage, catalog]
  )
  function changeGuild(next: string | null) {
    actions.clear()
    chooseGuild(next === previous?.ownGuildCode ? null : next)
    showView('teams')
  }
  const tabPanel = own || switchingRank
  return (
    <div className="min-w-0 space-y-(--kit-gap) text-primary-wh40k">
      <div className="flex min-w-0 flex-col gap-2 xl:flex-row xl:items-center xl:gap-4">
        <PageHeader
          title="War Room"
          className="mb-0 items-center justify-between xl:shrink-0 [&>div:first-child]:basis-auto [&>div:last-child]:basis-auto"
          actions={
            editable && current === 'teams' ? (
              <Button
                className="min-h-11 gap-1.5 px-3 text-sm"
                type="button"
                onClick={() => actions.edit(null)}
              >
                <Plus className="size-4" aria-hidden />
                New team
              </Button>
            ) : undefined
          }
        />
        {(tabPanel || options.length > 1) && (
          <div className="flex min-w-0 flex-wrap items-center gap-2 xl:flex-1 xl:justify-end">
            {options.length > 1 && (
              <select
                aria-label="Guild"
                value={guild}
                onChange={(event) => changeGuild(event.target.value)}
                className="min-h-11 min-w-0 max-w-full flex-1 basis-60 rounded-lg border border-(--card-border) bg-(--input-bg) px-2 text-sm font-medium sm:max-w-sm"
              >
                {options.map((option) => (
                  <option key={option.guildCode} value={option.guildCode}>
                    {option.label}
                    {option.guildCode === previous?.ownGuildCode
                      ? ' · Yours'
                      : ' · ' + option.teamCount}
                  </option>
                ))}
              </select>
            )}
            {tabPanel && (
              <SegmentedToggle<View>
                label="War Room views"
                semantics="tab"
                idPrefix={prefix}
                value={current}
                options={views.map((item) => ({
                  ...item,
                  controls: prefix + '-view-' + item.value
                }))}
                className="w-full sm:w-auto [&_button]:min-h-11 [&_button]:px-1 sm:[&_button]:px-3 sm:[&_button]:text-sm"
                onChange={(next) => {
                  showView(next)
                  actions.clear()
                }}
              />
            )}
          </div>
        )}
      </div>
      {data && !own && (
        <p className="text-sm text-secondary-wh40k">
          Shared teams · read-only. Readiness and usage are available for your
          own guild.
        </p>
      )}
      {loading && !switchingRank && (
        <Panel>
          <p role="status" className="text-sm">
            Loading War Room…
          </p>
          <Skeleton className="mt-3 h-32 rounded-lg" />
        </Panel>
      )}
      {room.error && (
        <Panel>
          <div className="flex flex-wrap items-center gap-2" role="alert">
            <p className="min-w-0 flex-1 basis-40 text-sm">
              {data
                ? 'Could not refresh. Showing the last results.'
                : 'Could not load these teams.'}
            </p>
            <Button
              type="button"
              className="min-h-11 text-sm"
              variant="outline"
              onClick={() => void room.refetch()}
              loading={room.isFetching}
              loadingText="Retrying…"
            >
              Try again
            </Button>
            {!selectedGuild && minRank !== 9 && !data && (
              <Button
                type="button"
                className="min-h-11 text-sm"
                variant="outline"
                onClick={() => setMinRank(9)}
              >
                Reset to Silver I
              </Button>
            )}
            {selectedGuild && (
              <Button
                type="button"
                className="min-h-11 text-sm"
                variant="outline"
                onClick={() => changeGuild(null)}
              >
                My guild
              </Button>
            )}
          </div>
        </Panel>
      )}
      {rosterStatus === 'error' &&
        data &&
        (current === 'teams' || current === 'mine') && (
          <div
            className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm"
            role="status"
          >
            <p className="min-w-0 flex-1 basis-44 text-secondary-wh40k">
              Roster details unavailable.
              {own && current === 'teams'
                ? ' Readiness uses your saved roster.'
                : ''}
            </p>
            <Button
              type="button"
              variant="outline"
              className="min-h-11 text-sm"
              onClick={() => void roster.refetch()}
            >
              Retry roster
            </Button>
          </div>
        )}
      {actions.notice && (
        <p
          role="status"
          ref={status}
          tabIndex={-1}
          className="scroll-mt-24 rounded-md text-sm font-medium wrap-anywhere"
        >
          {actions.notice}
        </p>
      )}
      {(data || switchingRank) && (
        <div
          role={tabPanel ? 'tabpanel' : undefined}
          id={prefix + '-view-' + current}
          aria-labelledby={tabPanel ? prefix + '-' + current : undefined}
          className="min-w-0 space-y-(--kit-gap)"
        >
          {current === 'teams' && (
            <MetaTeamTable
              key={guild}
              teams={bySide[side]}
              readinessById={readinessById}
              usedByUnit={usedByUnit}
              catalog={catalog}
              canEdit={editable}
              onEdit={actions.edit}
              onDelete={actions.remove}
              getHeroById={getHero}
              readinessAvailable={!!tabPanel}
              rosterStatus={rosterStatus}
              minRankIndex={tabPanel ? minRank : null}
              metaSnapshot={snapshot}
              onUseMow={actions.useMachine}
              raidSeason={raidSeason}
              loading={!!switchingRank}
              side={side}
              counts={{
                offense: bySide.offense.length,
                defense: bySide.defense.length
              }}
              onSide={(next) => {
                actions.clear()
                showSide(next)
              }}
              onMinRank={setMinRank}
            />
          )}
          {current === 'mine' && (
            <MyTeamsPanel
              retryCatalog={retryCatalog}
              raidSeason={raidSeason}
              catalog={catalog}
              getHeroById={getHero}
              rosterStatus={rosterStatus}
            />
          )}
          {current === 'matchups' && (
            <>
              <SnapshotStatus
                loaded={!!snapshot}
                failed={insights.isError}
                pending={insights.isPending}
                refreshing={insights.isFetching}
                refresh={() => void insights.refetch()}
              />
              {snapshot && (
                <MatchupsPanel
                  initialDefense={initialDefense}
                  snapshot={snapshot}
                  rank={minRank}
                  raidSeason={raidSeason}
                  catalog={catalog}
                  getHeroById={getHero}
                  rosterStatus={rosterStatus}
                  offense={bySide.offense}
                  defense={bySide.defense}
                  readinessById={readinessById}
                  usedByUnit={usedByUnit}
                />
              )}
            </>
          )}
          {current === 'analytics' && (
            <WarRoomAnalytics
              usage={data?.usage ?? []}
              myUsage={data?.myUsage ?? []}
              catalog={catalog}
            />
          )}
        </div>
      )}
      {actions.editing !== undefined && (
        <TeamFormDialog
          retryCatalog={retryCatalog}
          key={actions.editing?.id ?? 'new'}
          initialSide={side}
          team={actions.editing}
          catalog={catalog}
          onOpenChange={(open) => {
            if (!open) actions.edit(undefined)
          }}
          onSave={actions.save}
        />
      )}
      {actions.dialog}
    </div>
  )
}

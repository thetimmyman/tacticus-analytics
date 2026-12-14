'use client'
import { PageHeader, SegmentedToggle } from '@tacticus/ui-kit'
import { BossLevelsSection } from './_components/BossLevelsSection'
import { FilterPanel } from './_components/FilterPanel'
import { MetaAnalysisCalculationsFAQ } from './_components/MetaAnalysisFAQ'
import { RecommendedTeamsPanel } from './_components/RecommendedTeamsPanel'
import { useMetaAnalysisData } from './_hooks/useMetaAnalysisData'
import { useMetaFilterState } from './_hooks/useMetaFilterState'
import { categoryLabels, type Selection } from './_utils/analysis'
import type { MetaAnalysisClientProps } from './_types'

const views = [
  {
    value: 'picks' as const,
    label: 'Season picks',
    controls: 'meta-panel-picks'
  },
  {
    value: 'lineups' as const,
    label: 'Lineups',
    controls: 'meta-panel-lineups'
  }
]

export default function MetaAnalysisClient({
  initialSeason,
  initialSelection
}: MetaAnalysisClientProps) {
  const filter = useMetaFilterState(initialSeason, initialSelection)
  const { choice, change, selectedMetaTeams } = filter
  const lineups = choice.view === 'lineups'
  const data = useMetaAnalysisData({
    season: initialSeason,
    selectedRarities: choice.rarities,
    stage: choice.stage,
    encounter: choice.encounter,
    includeSinglePass: choice.includeSinglePass,
    loadDetail: lineups
  })
  const stage = lineups && data.detail ? data.detail.levelString : choice.stage
  const selectedFirstPass = data.singlePassStages.includes(stage)
  const categories = lineups
    ? [...new Set(data.detail?.compositions.flatMap(categoryLabels) ?? [])]
    : data.availableMetaTeams

  const selectStage = (stage: string) => {
    const opponent = data.cells.find((row) => row.levelString === stage)
    change({ stage, encounter: opponent?.encounterId ?? 0 })
  }
  const switchView = (view: Selection['view']) => {
    if (view === choice.view) return
    const first =
      choice.stage === 'all'
        ? data.cells[0]
        : data.cells.find(
            (row) =>
              row.levelString === choice.stage &&
              row.encounterId === choice.encounter
          )
    change({
      view,
      categories: [],
      ...(view === 'lineups' && first
        ? { stage: first.levelString, encounter: first.encounterId }
        : {})
    })
  }
  return (
    <div className="grid min-w-0 grid-cols-1 gap-(--kit-gap) text-primary-wh40k">
      <PageHeader
        className="mb-0"
        title="Meta Analysis"
        kicker={'Guild raids · Season ' + initialSeason}
        actions={
          <SegmentedToggle
            idPrefix="meta-view"
            semantics="tab"
            label="Analysis view"
            options={views}
            value={choice.view}
            onChange={switchView}
            className="w-full sm:w-auto [&_button]:min-h-11! [&_button]:px-4 [&_button]:text-sm"
          />
        }
      />
      <FilterPanel
        season={initialSeason}
        scope={data.scope}
        selectedRarities={choice.rarities}
        setSelectedRarities={filter.setSelectedRarities}
        availableLevels={data.availableLevels}
        levelFilter={stage}
        setLevelFilter={selectStage}
        showAllStages={!lineups}
        availableMetaTeams={categories}
        selectedMetaTeams={selectedMetaTeams}
        setSelectedMetaTeams={filter.setSelectedMetaTeams}
        recommendedLoading={
          data.recommendedLoading || data.detail?.loading === true
        }
        onRefresh={data.fetchAllData}
        onReset={filter.reset}
        singlePassStages={data.singlePassStages}
        includeSinglePass={choice.includeSinglePass || selectedFirstPass}
        setIncludeSinglePass={(included) =>
          change({
            includeSinglePass: included,
            ...(!included && selectedFirstPass
              ? { stage: 'all', encounter: 0, categories: [] }
              : {})
          })
        }
      />
      {data.directoryFailed && (
        <p
          role="alert"
          className="rounded-lg border border-(--card-border) bg-(--card-bg) p-3 text-sm"
        >
          Couldn’t refresh the stage list. Some encounters and single-pass
          markers may be missing. Use Refresh to try again.
        </p>
      )}
      <div
        role="tabpanel"
        tabIndex={0}
        hidden={lineups}
        id="meta-panel-picks"
        aria-labelledby="meta-view-picks"
        className="min-w-0 rounded-lg"
      >
        {!lineups && (
          <RecommendedTeamsPanel
            recommendedTeams={data.recommendedTeams}
            recommendedLoading={data.recommendedLoading}
            levelFilter={choice.stage}
            selectedMetaTeams={selectedMetaTeams}
            source={data.recommendedSource}
            onRetry={data.fetchAllData}
            onReset={filter.reset}
            onOpen={(team) => {
              change({
                view: 'lineups',
                stage: team.levelString,
                encounter: team.encounterId ?? 0,
                categories: []
              })
              requestAnimationFrame(() =>
                document.getElementById('meta-view-lineups')?.focus()
              )
            }}
          />
        )}
      </div>
      <div
        role="tabpanel"
        tabIndex={0}
        hidden={!lineups}
        id="meta-panel-lineups"
        aria-labelledby="meta-view-lineups"
        className="min-w-0 rounded-lg"
      >
        {lineups && (
          <BossLevelsSection
            analysis={data.detail}
            cells={data.cells}
            loading={data.recommendedLoading}
            failed={
              data.directoryFailed ||
              data.recommendedSource === 'fallback-error'
            }
            stage={stage}
            onSelect={(encounter) =>
              change({ stage, encounter, categories: [] })
            }
            categories={selectedMetaTeams}
            onRetry={data.fetchAllData}
            onClear={() => {
              if (data.detail) change({ categories: [] })
              else filter.reset()
            }}
          />
        )}
      </div>
      <MetaAnalysisCalculationsFAQ season={initialSeason} />
    </div>
  )
}

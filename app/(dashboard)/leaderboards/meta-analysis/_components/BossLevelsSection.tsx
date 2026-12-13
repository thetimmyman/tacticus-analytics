'use client'

import { SegmentedToggle, Panel, EmptyState } from '@tacticus/ui-kit'
import { BossPortrait } from '@/app/components/ui/BossPortrait'
import { getBossDisplayName } from '@/app/lib/resolvers/boss-identity'
import {
  catalogKey,
  nameForEncounter,
  type Encounter
} from '../_utils/analysis'
import type { BossAnalysis } from '../_types'
import { BossAnalysisPanel } from './BossAnalysisPanel'

interface Props {
  cells: Encounter[]
  analysis: BossAnalysis | null
  stage: string
  categories: Set<string>
  onSelect: (id: number) => void
  onRetry: () => void
  onClear: () => void
  loading: boolean
  failed: boolean
}
export function BossLevelsSection({
  cells,
  analysis,
  stage,
  categories,
  onSelect,
  onRetry,
  onClear,
  loading,
  failed
}: Props) {
  if (!analysis)
    return loading ? (
      <p
        role="status"
        className="py-6 text-center text-sm text-secondary-wh40k"
      >
        Looking up encounters…
      </p>
    ) : (
      <EmptyState
        title={
          failed
            ? 'Encounter list unavailable'
            : stage === 'all'
              ? 'No encounters in this view'
              : 'No matching encounter on ' + stage
        }
      >
        <span className="block">
          Choose another stage or reset the filters to see other encounters.
        </span>
        <button
          type="button"
          onClick={onClear}
          className="mt-2 min-h-11 rounded-lg border border-(--card-border) px-3 font-semibold hover:inset-ring-1"
        >
          Reset filters
        </button>
      </EmptyState>
    )
  const options = cells
    .filter((cell) => cell.levelString === analysis.levelString)
    .map((cell) => ({
      value: String(cell.encounterId),
      label: nameForEncounter(cell.encounterId),
      description: getBossDisplayName(cell.bossName)
    }))
  const name = getBossDisplayName(analysis.bossName)
  return (
    <Panel
      headingLevel={2}
      flush
      title={
        <span className="flex min-w-0 items-center gap-2.5">
          <span key={catalogKey(analysis)} aria-hidden className="shrink-0">
            <BossPortrait
              bossName={name}
              lookupName={analysis.bossName}
              size="medium"
            />
          </span>
          <span className="min-w-0">
            <span className="block text-xs font-medium text-secondary-wh40k">
              {analysis.levelString} · {nameForEncounter(analysis.encounterId)}
            </span>
            <span className="block text-lg font-bold wrap-anywhere">
              {name}
            </span>
          </span>
        </span>
      }
      actions={
        options.length > 1 && (
          <SegmentedToggle
            label="Encounter"
            options={options}
            value={String(analysis.encounterId)}
            onChange={(value) => onSelect(Number(value))}
            className="w-full sm:w-auto [&_button]:min-h-11!"
          />
        )
      }
    >
      <BossAnalysisPanel
        key={catalogKey(analysis)}
        analysis={analysis}
        selectedMetaTeams={categories}
        onRetry={onRetry}
        onClear={onClear}
      />
    </Panel>
  )
}

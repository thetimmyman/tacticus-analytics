'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { RARITY_HIERARCHY, type Rarity } from '@tacticus/app-core/rarity-utils'
import { widenMetaAnalysisScope } from '@/app/lib/meta/meta-analysis-scope'
import { categoryLabels, encounters } from '../_utils/analysis'
import {
  readSeason,
  readLineups,
  type Report,
  type Detail
} from '../_utils/read-analysis'
import type { BossAnalysis } from '../_types'

export interface UseMetaAnalysisDataParams {
  season: string
  selectedRarities: Rarity[]
  stage?: string
  encounter?: number
  includeSinglePass?: boolean
  loadDetail?: boolean
}

type Read<T> = { key: string; revision: number; result: T }
const none: string[] = []

export function useMetaAnalysisData({
  season,
  selectedRarities,
  stage = 'all',
  encounter = 0,
  includeSinglePass = false,
  loadDetail = true
}: UseMetaAnalysisDataParams) {
  const [revision, refresh] = useState(0)
  const [report, setReport] = useState<Read<Report>>()
  const [lineups, setLineups] = useState<Read<Detail>>()
  const rarity = RARITY_HIERARCHY.filter((r) =>
    selectedRarities.includes(r)
  ).join(',')
  const key = JSON.stringify([season, rarity])
  // Hide data from a different request immediately, including the render
  // before the old request is cancelled. A refresh of this key can keep it.
  const current = report?.key === key ? report : undefined
  const summary = current?.result
  const loading = current?.revision !== revision
  useEffect(() => {
    if (!loading) return
    const controller = new AbortController()
    const signal = controller.signal
    void readSeason(season, rarity, signal, summary).then((result) => {
      if (!signal.aborted) setReport({ key, revision, result })
    })
    return () => controller.abort()
  }, [loading, season, rarity, key, revision, summary])

  const singlePassStages = summary?.directory.singlePass ?? none
  const cells = useMemo(() => {
    if (!summary) return []
    const list = encounters(
      summary.directory.names,
      summary.picks.rows,
      RARITY_HIERARCHY.filter((r) => rarity.split(',').includes(r))
    )
    return list.filter(
      (row) =>
        includeSinglePass ||
        row.levelString === stage ||
        !singlePassStages.includes(row.levelString)
    )
  }, [summary, rarity, stage, includeSinglePass, singlePassStages])
  const enemy =
    stage === 'all'
      ? cells[0]
      : cells.find(
          (row) => row.levelString === stage && row.encounterId === encounter
        )
  const lineupsKey = JSON.stringify([
    season,
    enemy?.rarity,
    enemy?.set,
    enemy?.encounterId
  ])
  const focus = lineups?.key === lineupsKey ? lineups : undefined
  const detailLoading = focus?.revision !== revision
  const previous = focus?.result
  // The overview needs only the directory and global picks. Fetch one
  // encounter on demand, even when a season has dozens of bosses and primes.
  useEffect(() => {
    if (!loadDetail || loading || !enemy || !detailLoading) return
    const controller = new AbortController()
    const signal = controller.signal
    void readLineups(season, enemy, signal, previous).then((result) => {
      if (!signal.aborted) setLineups({ key: lineupsKey, revision, result })
    })
    return () => controller.abort()
  }, [
    loadDetail,
    loading,
    enemy,
    season,
    revision,
    lineupsKey,
    detailLoading,
    previous
  ])

  const detail: BossAnalysis | null =
    enemy && loadDetail
      ? {
          ...enemy,
          compositions: previous?.rows ?? [],
          loading: detailLoading,
          error: previous?.source === 'fallback-error' ? 'Unavailable' : null,
          source: previous?.source
        }
      : null
  const picks = summary?.picks
  const scope = picks?.scope ?? null
  const recommendedTeams = (picks?.rows ?? []).filter(
    (row) =>
      includeSinglePass ||
      row.levelString === stage ||
      !singlePassStages.includes(row.levelString)
  )
  const availableLevels = [...new Set(cells.map((row) => row.levelString))]
  const availableMetaTeams = [
    ...new Set(
      recommendedTeams.flatMap((row) => categoryLabels(row.composition))
    )
  ].sort()
  return {
    recommendedTeams,
    cells,
    detail,
    availableLevels,
    availableMetaTeams,
    singlePassStages,
    directoryFailed: summary?.directoryFailed ?? false,
    scope:
      loadDetail && previous?.scope
        ? widenMetaAnalysisScope(scope, previous.scope)
        : scope,
    recommendedSource: picks?.source ?? null,
    recommendedLoading: loading,
    fetchAllData: useCallback(() => refresh((old) => old + 1), [])
  }
}

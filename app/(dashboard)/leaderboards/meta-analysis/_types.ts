import type { TeamComposition } from '@tacticus/app-core/meta-analysis.types'

export interface MetaAnalysisClientProps {
  initialSeason: string
  initialSelection?: import('./_utils/analysis').Selection
}

/** Mirrors `x-meta-source`: empty (`meta-atlas-rpc`), disabled, or a failed RPC sent as 200. */
export type MetaAnalysisSource =
  'meta-atlas-rpc' | 'fallback-disabled' | 'fallback-error'

export interface BossAnalysis {
  rarity: string
  set: number
  levelString: string
  bossName: string
  encounterId: number
  bossType: 'main' | 'side-left' | 'side-right'
  compositions: TeamComposition[]
  loading: boolean
  error: string | null
  source?: MetaAnalysisSource | null
}

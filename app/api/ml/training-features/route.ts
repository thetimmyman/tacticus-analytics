import { NextRequest, NextResponse } from 'next/server'
import { Errors } from '@/app/lib/errors/AppError'
import { withErrorHandler } from '@/app/lib/middleware/errorHandler'
import { createComponentLogger } from '@/app/lib/logging'
const logger = createComponentLogger('api.ml.training-features')
import type { MlTrainingFeaturesApiResponse } from '@/app/lib/ml/api-types'
import {
  buildMlTrainingFeatureRow,
  parseMlPositiveIntParam,
  type MlTrainingRpcRow
} from '@/app/lib/ml/row-mappers'
import {
  authorizeMlRouteScope,
  callUntypedMlRpc
} from '@/app/lib/ml/route-helpers'

export const dynamic = 'force-dynamic'

const compareSeasonLabels = (a: string, b: string): number => {
  const numA = Number(a)
  const numB = Number(b)
  const aIsNumeric = a.trim().length > 0 && Number.isFinite(numA)
  const bIsNumeric = b.trim().length > 0 && Number.isFinite(numB)
  if (aIsNumeric && bIsNumeric && numA !== numB) {
    return numA - numB
  }
  return a.localeCompare(b, undefined, { numeric: true })
}

const sortUniqueSeasons = (seasons: string[]): string[] =>
  Array.from(new Set(seasons)).sort(compareSeasonLabels)

const parseSeasonList = (value: string | null): string[] | null => {
  if (!value) return null
  const seasons = value
    .split(',')
    .map((season) => season.trim())
    .filter((season) => season.length > 0)
  return seasons.length > 0 ? sortUniqueSeasons(seasons) : null
}

export const GET = withErrorHandler(async (request: NextRequest) => {
  const requestStartedAt = Date.now()
  const searchParams = request.nextUrl.searchParams
  const guildCode = searchParams.get('guild')?.trim()
  const clusterCode = searchParams.get('cluster')?.trim() || null
  const seasonList = parseSeasonList(searchParams.get('seasons'))

  try {
    const {
      guildCode: scopedGuildCode,
      clusterCode: scopedClusterCode,
      supabase
    } = await authorizeMlRouteScope(guildCode, clusterCode)
    const minMetaAttacks = parseMlPositiveIntParam(
      searchParams.get('minMetaAttacks'),
      25
    )
    const minLoopSamples = parseMlPositiveIntParam(
      searchParams.get('minLoopSamples'),
      2
    )
    const limit = parseMlPositiveIntParam(searchParams.get('limit'), 5000)

    const { data, error } = await callUntypedMlRpc(
      supabase,
      'get_ml_training_features',
      {
        p_guild_code: scopedGuildCode,
        p_seasons: seasonList ?? undefined,
        p_cluster_code: scopedClusterCode ?? undefined,
        p_min_meta_attacks: minMetaAttacks,
        p_min_loop_samples: minLoopSamples,
        p_limit: limit
      }
    )

    if (error) {
      // RPC not deployed: return empty results.
      if (error.code === '42883') {
        logger.info(
          { guildCode: scopedGuildCode },
          'ML training features RPC not available (function not deployed)'
        )
        const emptyResponse: MlTrainingFeaturesApiResponse = {
          success: true,
          source: 'rpc_v1',
          guildCode: scopedGuildCode,
          seasons: seasonList ?? [],
          rows: [],
          summary: {
            totalRows: 0,
            coldStartRows: 0,
            sparseRows: 0,
            sufficientRows: 0
          }
        }
        return NextResponse.json(emptyResponse, {
          headers: { 'Cache-Control': 'private, max-age=300' }
        })
      }

      logger.error(
        {
          guildCode: scopedGuildCode,
          clusterCode: scopedClusterCode,
          seasons: seasonList,
          code: error.code,
          message: error.message
        },
        'Failed to fetch ML training features'
      )
      throw Errors.database('Failed to fetch ML training features', {
        guildCode: scopedGuildCode,
        clusterCode: scopedClusterCode,
        seasons: seasonList,
        code: error.code,
        details: error.message
      })
    }

    const rows = ((data ?? []) as MlTrainingRpcRow[]).map((row) =>
      buildMlTrainingFeatureRow(row)
    )
    const response: MlTrainingFeaturesApiResponse = {
      success: true,
      source: 'rpc_v1',
      guildCode: scopedGuildCode,
      seasons: seasonList ?? sortUniqueSeasons(rows.map((row) => row.season)),
      rows,
      summary: {
        totalRows: rows.length,
        coldStartRows: rows.filter((row) => row.isColdStart).length,
        sparseRows: rows.filter((row) => row.dataDensity === 'sparse').length,
        sufficientRows: rows.filter((row) => row.dataDensity === 'sufficient')
          .length
      }
    }

    const latencyMs = Date.now() - requestStartedAt
    logger.info(
      {
        guildCode: scopedGuildCode,
        clusterCode: scopedClusterCode,
        seasons: response.seasons,
        latencyMs,
        rowCount: rows.length,
        coldStartRows: response.summary.coldStartRows,
        sparseRows: response.summary.sparseRows,
        sufficientRows: response.summary.sufficientRows
      },
      'ML training features fetched'
    )

    return NextResponse.json(response, {
      headers: {
        'Cache-Control': 'private, max-age=60, stale-while-revalidate=120',
        'X-ML-Latency-Ms': String(latencyMs)
      }
    })
  } catch (error) {
    const latencyMs = Date.now() - requestStartedAt
    logger.error(
      {
        guildCode,
        clusterCode,
        seasons: seasonList,
        latencyMs,
        error: error instanceof Error ? error.message : 'unknown_error'
      },
      'ML training features request failed'
    )
    throw error
  }
})

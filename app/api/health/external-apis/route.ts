import { NextRequest, NextResponse } from 'next/server'
import {
  runExternalApiHealthChecks,
  getExternalApiHealthSummary
} from '@/app/lib/health'
import { withErrorHandler } from '@/app/lib/middleware/errorHandler'
import { Errors, rethrowIfAppError } from '@/app/lib/errors/AppError'
import { logger } from '@/app/lib/logging'
import { requireBearerSecret } from '@/app/lib/auth/require-header-secret'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

export const GET = withErrorHandler(
  async (request: NextRequest): Promise<NextResponse> => {
    requireBearerSecret(request, {
      secret: process.env.HEALTH_CHECK_SECRET,
      envVarName: 'HEALTH_CHECK_SECRET',
      endpoint: '/api/health/external-apis'
    })

    const startTime = Date.now()

    try {
      const results = await runExternalApiHealthChecks({ emitAlerts: false })
      const summary = getExternalApiHealthSummary(results)
      const responseTime = Date.now() - startTime
      let status: 'healthy' | 'degraded' | 'unknown' = 'healthy'
      if (summary.allHealthy === null) status = 'unknown'
      else if (!summary.allHealthy) status = 'degraded'

      return NextResponse.json(
        {
          status,
          timestamp: new Date().toISOString(),
          responseTimeMs: responseTime,
          summary: {
            allHealthy: summary.allHealthy,
            unhealthyApis: summary.unhealthyApis,
            deferredApis: summary.deferredApis,
            totalResponseTimeMs: summary.totalResponseTimeMs
          },
          apis: {
            tacticus: results.tacticus,
            discord: results.discord,
            resend: results.resend,
            loki: results.loki
          }
        },
        { status: 200 } // Never 503: an outside service being down is not ours.
      )
    } catch (error) {
      rethrowIfAppError(error)
      logger.error({ err: error }, 'Health check failed')
      throw Errors.fromResponse(500, {
        status: 'error',
        timestamp: new Date().toISOString(),
        responseTimeMs: Date.now() - startTime,
        error: 'Health check failed'
      })
    }
  }
)

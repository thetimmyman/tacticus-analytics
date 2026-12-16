import { NextRequest, NextResponse } from 'next/server'
import { requireAuthForApi } from '@/app/lib/auth'
import { getUserAccessLevels } from '@/app/lib/services/feature-release-service'
import {
  withErrorHandler,
  rethrowIfAuthError
} from '@/app/lib/middleware/errorHandler'
import { Errors, rethrowIfAppError } from '@/app/lib/errors/AppError'
import { logger } from '@/app/lib/logging'

export const GET = withErrorHandler(async (_request: NextRequest) => {
  try {
    const authData = await requireAuthForApi()

    const levels = await getUserAccessLevels(authData.user.id)

    return NextResponse.json(levels, {
      headers: {
        'Cache-Control': 'private, max-age=60'
      }
    })
  } catch (err) {
    rethrowIfAppError(err)
    rethrowIfAuthError(err)
    logger.error({ err }, 'Feature access level lookup failed')
    throw Errors.internal()
  }
})

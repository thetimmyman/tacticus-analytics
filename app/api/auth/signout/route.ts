import { NextRequest, NextResponse } from 'next/server'
import { signOut } from '@/app/lib/auth'
import { createRouteAuthClient } from '@/app/lib/auth/server'
import { APP_ORIGINS } from '@tacticus/app-core/app-config'
import { withErrorHandler } from '@/app/lib/middleware/errorHandler'

export const dynamic = 'force-dynamic'

export const POST = withErrorHandler(
  async (request?: NextRequest): Promise<Response> => {
    const { client, applyCookies } = await createRouteAuthClient(request, {
      guardMfa: true
    })
    await signOut(client)

    const baseUrl = APP_ORIGINS.CURRENT
    return applyCookies(NextResponse.redirect(new URL('/', baseUrl)))
  }
)

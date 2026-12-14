'use client'

import { useSearchParams, useRouter } from 'next/navigation'
import { useEffect, useState } from 'react'
import { createComponentLogger } from '@/app/lib/logging/client'
import { dbClient } from '@/app/lib/db/client'
import { authConfig } from '@/app/lib/auth/config'
import { RecoveryPanel } from '@/app/components/error/RecoveryPanel'
import { checkingSignIn, signInNotice } from '@/app/components/error/recovery'

const logger = createComponentLogger('auth.error.page')
const SAFE_AUTH_ERROR_CODES = new Set([
  'access_denied',
  'auth_failed',
  'configuration',
  'link_expired',
  'membership_lookup_failed',
  'middleware_error',
  'no_code',
  'onboarding_progress_missing',
  'proxy_error',
  'session_exchange',
  'unexpected'
])

export default function AuthErrorPage() {
  const searchParams = useSearchParams()
  const router = useRouter()
  const error = searchParams.get('error')
  const description = searchParams.get('description')
  const provider = searchParams.get('provider')
  const [checking, setChecking] = useState(true)

  useEffect(() => {
    if (!error) return
    if (error === 'access_denied') {
      logger.warn('[Auth Error Page] Sign-in was cancelled')
    } else {
      logger.error(
        {
          event: 'auth_error',
          errorCode: SAFE_AUTH_ERROR_CODES.has(error) ? error : 'unknown',
          hasDescription: Boolean(description)
        },
        '[Auth Error Page] Error'
      )
    }
  }, [error, description])

  useEffect(() => {
    let current = true
    async function check() {
      try {
        const {
          data: { session }
        } = await dbClient().auth.getSession()
        if (!current) return
        if (session) {
          router.replace(authConfig.redirects.afterLogin || '/')
          return
        }
      } catch {
        if (!current) return
        logger.error(
          { event: 'session_check_failed' },
          '[Auth Error Page] Could not check sign-in'
        )
      }
      setChecking(false)
    }
    void check()
    return () => {
      current = false
    }
  }, [router])

  return (
    <RecoveryPanel
      notice={
        checking ? checkingSignIn : signInNotice(error, description, provider)
      }
    />
  )
}

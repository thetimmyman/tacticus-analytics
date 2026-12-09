'use server'

import { redirect } from 'next/navigation'
import { db } from '@/app/lib/db'
import {
  consentPath,
  loginPathFor,
  parseAuthorizationId,
  resolveConsentUser,
  safeRedirectTarget
} from '@/app/lib/oauth/consent'
import { createComponentLogger } from '@/app/lib/logging'

const logger = createComponentLogger('oauth.consent.actions')

async function decide(formData: FormData, allow: boolean): Promise<never> {
  const id = parseAuthorizationId(formData.get('authorization_id'))
  if (!id) redirect('/oauth/consent?error=invalid')

  const supabase = await db()
  const caller = await resolveConsentUser(supabase)
  if (caller.state === 'signed-out') redirect(loginPathFor(consentPath(id)))
  if (caller.state === 'banned') redirect('/auth/suspended')

  const { data, error } = allow
    ? await supabase.auth.oauth.approveAuthorization(id, {
        skipBrowserRedirect: true
      })
    : await supabase.auth.oauth.denyAuthorization(id, {
        skipBrowserRedirect: true
      })

  const target = safeRedirectTarget(data?.redirect_url)
  if (error || !target) {
    logger.warn({ err: error, allow }, 'OAuth consent decision failed')
    redirect(`${consentPath(id)}&error=decision`)
  }
  redirect(target)
}

export async function approveConsent(formData: FormData): Promise<never> {
  return decide(formData, true)
}

export async function denyConsent(formData: FormData): Promise<never> {
  return decide(formData, false)
}

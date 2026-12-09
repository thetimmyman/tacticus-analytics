'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { db } from '@/app/lib/db'
import { loginPathFor, resolveConsentUser } from '@/app/lib/oauth/consent'
import { createComponentLogger } from '@/app/lib/logging'

const logger = createComponentLogger('oauth.connected-apps.actions')
const PATH = '/oauth/connected-apps'

/** Revoking a grant also ends that app's sessions, so its tokens stop working. */
export async function disconnectApp(formData: FormData): Promise<never> {
  const clientId = formData.get('client_id')
  if (
    typeof clientId !== 'string' ||
    !/^[A-Za-z0-9_-]{1,128}$/.test(clientId)
  ) {
    redirect(`${PATH}?error=disconnect`)
  }
  const supabase = await db()
  const caller = await resolveConsentUser(supabase)
  if (caller.state === 'signed-out') redirect(loginPathFor(PATH))
  if (caller.state === 'banned') redirect('/auth/suspended')

  const { error } = await supabase.auth.oauth.revokeGrant({ clientId })
  if (error) {
    logger.warn({ err: error }, 'Disconnecting an OAuth app failed')
    redirect(`${PATH}?error=disconnect`)
  }
  revalidatePath(PATH)
  redirect(`${PATH}?disconnected=1`)
}

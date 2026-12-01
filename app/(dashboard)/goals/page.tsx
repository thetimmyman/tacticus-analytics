import { requireAuth } from '@/app/lib/auth'
import { createPageMetadata } from '@/app/lib/metadata'
import GoalsClient from './GoalsClient'

export const dynamic = 'force-dynamic'

export const metadata = createPageMetadata({
  title: 'Goals',
  description:
    'Keep a short list of personal goals for Tacticus and track your progress. Saved on this device only.',
  path: '/goals'
})

export default async function GoalsPage() {
  // requireAuth is the active-membership gate shared by the dashboard pages.
  // Goals are stored in this browser, so the only thing the page needs from the
  // server is the account id that names the browser storage slot.
  const { user } = await requireAuth()
  return <GoalsClient userId={user.id} />
}

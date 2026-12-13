import { requireAuth } from '@/app/lib/auth'
import { Suspense } from 'react'
import { createPageMetadata } from '@/app/lib/metadata'
import ClientPage from './ClientPage'

export const metadata = createPageMetadata({
  title: 'War Team Analysis',
  description:
    'Check how your guild performed with five attackers by zone, debuff level and defending lineup.',
  path: '/wars/analyze/team'
})

export default async function Page() {
  const { profile } = await requireAuth()
  return (
    <Suspense fallback={<p role="status">Loading team analysis…</p>}>
      <ClientPage guildCode={profile.guild_code ?? null} />
    </Suspense>
  )
}

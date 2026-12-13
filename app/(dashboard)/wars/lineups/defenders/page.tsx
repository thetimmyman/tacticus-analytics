import { requireAuth } from '@/app/lib/auth'
import { Suspense } from 'react'
import { createPageMetadata } from '@/app/lib/metadata'
import DefenderPerformancePage from '@/app/(dashboard)/wars/performance/defenders/ClientPage'

export const metadata = createPageMetadata({
  title: 'Defense Heroes',
  description:
    'Per-unit guild war defense hero hold rates. Part of the Lineups page.',
  path: '/wars/lineups/defenders'
})

export default async function Page() {
  const { profile } = await requireAuth()
  return (
    <Suspense fallback={<p role="status">Loading hero results…</p>}>
      <DefenderPerformancePage guildCode={profile.guild_code ?? null} />
    </Suspense>
  )
}

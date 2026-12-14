import { Suspense } from 'react'
import { redirect } from 'next/navigation'
import { NavigationServer } from '@/app/components/NavigationServer'
import { getAuthUser } from '@/app/lib/auth'
import { getLiveStats } from '@/app/lib/data/get-live-stats'
import { LiveStatsSection } from '@/app/components/homepage/LiveStatsSection'
import { FeatureHighlights } from '@/app/components/homepage/FeatureHighlights'
import { HeroCTA } from '@/app/components/homepage/HeroCTA'
import { FinalCTA } from '@/app/components/homepage/FinalCTA'
import { MarketingDeferredSections } from '@/app/components/homepage/MarketingDeferredSections'
import { createPageMetadata } from '@/app/lib/metadata'

export const dynamic = 'force-dynamic'

export const metadata = createPageMetadata({
  title: 'Guild Raid Analytics for Tacticus',
  description:
    'Track guild raid tokens, battle performance, leaderboards, and meta teams for Warhammer 40,000: Tacticus.',
  path: '/',
  image: {
    url: '/WarpForgedDashboard.png',
    width: 1536,
    height: 1024,
    alt: 'Tacticus Analytics'
  }
})

async function LiveStatsLoader() {
  const liveStats = await getLiveStats()
  return <LiveStatsSection initialStats={liveStats} />
}

export default async function HomePage() {
  const authData = await getAuthUser()

  // Matches authConfig.redirects.afterLogin.
  if (authData?.user) {
    redirect('/home')
  }

  return (
    <div className="min-h-screen">
      {/* Navigation */}
      <NavigationServer user={authData?.user} profile={authData?.profile} />

      <HeroCTA />

      {/* Streamed so the slow stats query does not block first paint */}
      <Suspense fallback={<LiveStatsSection initialStats={null} />}>
        <LiveStatsLoader />
      </Suspense>

      <FeatureHighlights />
      <MarketingDeferredSections />

      {/* Final CTA Section */}
      <FinalCTA />
    </div>
  )
}

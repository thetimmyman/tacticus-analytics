import { NavigationServer } from '@/app/components/NavigationServer'
import { getAuthUser } from '@/app/lib/auth'
import ExploreContent from './ExploreContent'
import { Suspense } from 'react'
import { Loader2 } from 'lucide-react'
import { Metadata } from 'next'
import { BreadcrumbStructuredData } from '@/app/components/StructuredData'

export const revalidate = 300

export const metadata: Metadata = {
  title: 'Explore Guilds - Tacticus Analytics | Guild Rankings & Performance',
  description:
    'Compare public Tacticus guild raid snapshots, boss damage, and cluster rankings.',
  keywords:
    'tacticus guilds, guild rankings, guild performance, cluster rankings, guild statistics, tacticus leaderboards',
  alternates: {
    canonical: '/explore'
  },
  openGraph: {
    title: 'Explore Guilds - Tacticus Analytics',
    description:
      'Compare public guild raid snapshots, boss damage, and cluster rankings.',
    images: ['/explore/og']
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Explore Guilds - Tacticus Analytics',
    description:
      'Compare public guild raid snapshots, boss damage, and cluster rankings.',
    images: ['/explore/og']
  }
}

export default async function ExplorePage() {
  const authData = await getAuthUser()

  return (
    <>
      <NavigationServer user={authData?.user} profile={authData?.profile} />

      <BreadcrumbStructuredData
        items={[
          { name: 'Home', url: 'https://www.tacticusanalytics.com/' },
          {
            name: 'Explore Guilds',
            url: 'https://www.tacticusanalytics.com/explore'
          }
        ]}
      />
      <div className="mx-auto w-full max-w-7xl px-3 py-3 sm:px-6 sm:py-5 lg:px-8">
        <Suspense
          fallback={
            <div
              role="status"
              className="flex items-center justify-center gap-2 py-20 text-secondary-wh40k"
            >
              <Loader2 aria-hidden="true" className="size-5 animate-spin" />
              Loading public guilds…
            </div>
          }
        >
          <ExploreContent />
        </Suspense>
      </div>
    </>
  )
}

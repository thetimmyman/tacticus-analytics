import type { Metadata } from 'next'
import { NavigationServer } from '@/app/components/NavigationServer'
import { getAuthUser, type AuthData } from '@/app/lib/auth'
import { serviceDb } from '@/app/lib/db'
import { OUTBOUND_KILL_SWITCH_KEY } from '@/supabase/functions/_shared/outbound-kill-switch-core'
import { Roadmap } from './Roadmap'
import {
  roadmapItem,
  type RoadmapItem,
  type RoadmapViewer
} from './roadmap-items'

function viewer(auth: AuthData | null): RoadmapViewer {
  if (!auth) return 'guest'
  if (auth.user.membershipStatus !== 'active') return 'inactive'
  const role = auth.profile?.role?.toLowerCase()
  return role === 'leader' || role === 'officer' ? role : 'member'
}

async function getFeatures() {
  try {
    const { data, error } = await serviceDb()
      .from('feature_releases')
      .select('display_name, description, release_stage, route')
      .neq('feature_key', OUTBOUND_KILL_SWITCH_KEY)
      .order('sort_order', { ascending: true })
    if (error || !data) throw error ?? new Error('Missing release list')
    return data
  } catch (error) {
    console.error('Failed to fetch features:', error)
    return null
  }
}

export const metadata: Metadata = {
  title: 'Product Roadmap | Tacticus Analytics',
  description:
    'Live roadmap for Tacticus Analytics. Track public features, test releases, and planned guild raid workflows.',
  alternates: {
    canonical: '/community/roadmap'
  }
}

export const revalidate = 300

export default async function ProductRoadmapPage() {
  const [authData, rows] = await Promise.all([
    getAuthUser().catch(() => null),
    getFeatures()
  ])
  const access = viewer(authData)
  const features =
    rows
      ?.map((row) => roadmapItem(row, access))
      .filter((item): item is RoadmapItem => item !== null) ?? null
  return (
    <>
      <NavigationServer user={authData?.user} profile={authData?.profile} />
      <Roadmap items={features} isGuest={access === 'guest'} />
    </>
  )
}

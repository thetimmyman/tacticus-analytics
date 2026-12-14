import { requireRole } from '@/app/lib/auth'
import { createPageMetadata } from '@/app/lib/metadata'
import MatchupGridClient from './MatchupGridClient'

export const metadata = createPageMetadata({
  title: 'Matchup Grid',
  description:
    'How often each guild war attack team type clears each defense team type, with the number of battles behind every rate.',
  path: '/war-room/matchups'
})

export default async function MatchupGridPage({
  searchParams
}: {
  searchParams: Promise<{
    season?: string | string[]
    defense?: string | string[]
  }>
}) {
  await requireRole('member')
  const { season, defense } = await searchParams
  return (
    <MatchupGridClient
      raidSeason={typeof season === 'string' ? season : null}
      initialDefense={typeof defense === 'string' ? defense : undefined}
    />
  )
}

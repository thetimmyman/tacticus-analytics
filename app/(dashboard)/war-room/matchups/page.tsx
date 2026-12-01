import { requireRole } from '@/app/lib/auth'
import { createPageMetadata } from '@/app/lib/metadata'
import MatchupGridClient from './MatchupGridClient'

export const metadata = createPageMetadata({
  title: 'Matchup Grid',
  description:
    'How often each guild war attack team type clears each defence team type, with the number of battles behind every rate.',
  path: '/war-room/matchups'
})

export default async function MatchupGridPage() {
  await requireRole('member')
  return (
    <div className="px-4 py-6">
      <MatchupGridClient />
    </div>
  )
}

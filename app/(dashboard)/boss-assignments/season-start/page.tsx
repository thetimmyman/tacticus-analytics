import { requireBossAssignmentsAccess } from '@/app/(dashboard)/boss-assignments/_lib/access'
import SeasonStartBoardPanel from './SeasonStartBoardPanel'

export const dynamic = 'force-dynamic'

export const metadata = {
  title: 'Season Start | Tacticus Analytics',
  description: 'Claim your opening boss for the new Guild Raid season'
}

export default async function SeasonStartPage() {
  const { profile } = await requireBossAssignmentsAccess()
  return <SeasonStartBoardPanel guildCode={profile.guild_code ?? ''} />
}

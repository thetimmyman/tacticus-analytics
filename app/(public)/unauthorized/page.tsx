import { RecoveryPanel } from '@/app/components/error/RecoveryPanel'
import { accessNotice, type AccessQuery } from '@/app/components/error/recovery'
import { createPageMetadata } from '@/app/lib/metadata'

export const metadata = createPageMetadata({
  title: 'Access Denied',
  description:
    'Authorization error page for missing guild, cluster, role, or feature access in Tacticus Analytics.',
  path: '/unauthorized'
})

export default async function UnauthorizedPage({
  searchParams
}: {
  searchParams: Promise<AccessQuery>
}) {
  return <RecoveryPanel notice={accessNotice(await searchParams)} />
}

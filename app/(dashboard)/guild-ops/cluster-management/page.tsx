import { requireActiveMembership } from '@/app/lib/auth'
import { isClusterLeaderRole } from '@/app/lib/auth/role-predicates'
import { getServerClusterContext } from '@/app/lib/auth/cached-auth'
import { checkFeatureAccess } from '@/app/lib/services/feature-release-service'
import { redirect } from 'next/navigation'
import ClusterManagement from '@/app/(dashboard)/leaderboards/components/ClusterManagement'

interface PageProps {
  searchParams: Promise<{ tab?: string }>
}

export const metadata = {
  title: 'Cluster Management | Guild Ops',
  description: 'Manage cluster membership, identity, and cross-guild webhooks.'
}

/** Cluster leaders only; callers without a cluster are redirected. */
export default async function ClusterManagementPage({
  searchParams
}: PageProps) {
  const { profile } = await requireActiveMembership()
  if (!isClusterLeaderRole(profile.role)) {
    redirect(
      `/unauthorized?required=leader&current=${profile.role ?? 'member'}`
    )
  }
  if (!profile.user_id) redirect('/dashboard')

  const [clusterContext, proactive] = await Promise.all([
    getServerClusterContext(profile.user_id),
    checkFeatureAccess(profile.user_id, 'proactive_token_management')
  ])
  if (!clusterContext.clusterCode) redirect('/home')

  const params = await searchParams
  return (
    <ClusterManagement
      userGuildCode={profile.guild_code ?? undefined}
      userRole={profile.role ?? undefined}
      clusterCode={clusterContext.clusterCode}
      initialTab={params.tab}
      showProactiveTokenManagement={proactive?.has_access === true}
    />
  )
}

import { getRuntimeProfile } from '@tacticus/app-core/runtime-profile'
import { requireSeasonPlanOfficerContext } from '@/app/api/guild-raid/season-plan/_shared'
import { ReleaseStageBadge } from '@/app/components/release/ReleaseStageBadge'
import {
  getFeatureReleaseStage,
  checkFeatureAccess
} from '@/app/lib/services/feature-release-service'
import { requireBossAssignmentsAccess } from '@/app/(dashboard)/boss-assignments/_lib/access'
import { BossAssignmentsHeader } from './components/BossAssignmentsHeader'
import { isOfficerLeaderOrAdminRole } from '@/app/lib/auth/role-predicates'

export default async function BossAssignmentsLayout({
  children
}: {
  children: React.ReactNode
}) {
  if (getRuntimeProfile() === 'desktop') {
    const { supabase, user } = await requireSeasonPlanOfficerContext({
      allowMemberRead: true
    })
    const access = await checkFeatureAccess(
      user.id,
      'boss_assignment_season_planner',
      supabase
    )
    return (
      <div className="min-w-0 space-y-(--kit-gap)">
        <BossAssignmentsHeader saved hasSeasonAccess={access.has_access} />
        <div>{children}</div>
      </div>
    )
  }
  // The auth call is React-cached, so this adds no round-trip.
  const { user, profile, canEdit } = await requireBossAssignmentsAccess()
  const [stage, seasonAccess] = await Promise.all([
    getFeatureReleaseStage('boss_assignments'),
    checkFeatureAccess(user.id, 'boss_assignment_season_planner')
  ])
  const canUseSeasonPlanner =
    canEdit && isOfficerLeaderOrAdminRole(profile.role)

  return (
    <div className="min-w-0 space-y-(--kit-gap)">
      <BossAssignmentsHeader
        badge={
          stage && stage !== 'public' ? (
            <ReleaseStageBadge stage={stage} size="md" />
          ) : undefined
        }
        hasSeasonAccess={canUseSeasonPlanner && seasonAccess.has_access}
        hasSeasonStart
      />

      <div>{children}</div>
    </div>
  )
}

import {
  workspaces,
  type WorkspaceSection
} from '@/app/components/navigation/workspaces'
import type { ReleaseStage } from '@/app/lib/utils/release-stage'

export type RoadmapViewer =
  'guest' | 'inactive' | 'member' | 'officer' | 'leader'

export type RoadmapItem = {
  name: string
  summary: string | null
  stage: ReleaseStage
  href: string | null
  note: string | null
}
type ReleaseListing = {
  display_name: string
  description: string | null
  release_stage: string
  route: string | null
}

// A release can outlive the page it described. Use exact destinations from
// navigation, plus the planner which is reached from inside Assignments.
const destinations = new Map<string, WorkspaceSection>()
for (const workspace of workspaces) {
  for (const section of workspace.sections) {
    if (
      !section.external &&
      !section.appAdminOnly &&
      !section.deployment &&
      !section.requiresCluster &&
      section.href !== '/community/roadmap'
    ) {
      destinations.set(section.href, section)
    }
  }
}
destinations.set('/boss-assignments/season', {
  href: '/boss-assignments/season',
  label: 'Season planner',
  roles: ['officer', 'leader']
})

export function roadmapItem(
  row: ReleaseListing,
  viewer: RoadmapViewer
): RoadmapItem | null {
  const stage = row.release_stage
  if (
    stage !== 'public' &&
    stage !== 'beta' &&
    stage !== 'alpha' &&
    stage !== 'coming_soon'
  )
    return null
  const item: RoadmapItem = {
    name: row.display_name,
    summary: row.description,
    stage,
    href: null,
    note: null
  }
  if (stage === 'alpha' || stage === 'coming_soon') return item
  const route = row.route === '/guild-management/war' ? '/wars' : row.route
  const section = route ? destinations.get(route) : undefined
  if (!section) return { ...item, note: 'No direct page' }
  if (viewer === 'inactive')
    return { ...item, note: 'Active membership required' }
  const restricted = section.roles?.length && !section.roles.includes('member')
  const note = restricted
    ? section.roles?.includes('officer')
      ? 'Officers and leaders'
      : 'Leaders only'
    : null
  const eligible =
    viewer === 'guest' ||
    !section.roles?.length ||
    section.roles.includes(viewer)
  return { ...item, href: eligible ? section.href : null, note }
}

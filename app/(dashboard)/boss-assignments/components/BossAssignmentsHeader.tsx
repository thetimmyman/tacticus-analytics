import type { ReactNode } from 'react'
import { PageHeader } from '@tacticus/ui-kit'
import {
  BossAssignmentsSubnav,
  type BossAssignmentsSubnavProps
} from '../_components/BossAssignmentsSubnav'
export function BossAssignmentsHeader({
  badge,
  saved,
  ...tabs
}: BossAssignmentsSubnavProps & { badge?: ReactNode; saved?: boolean }) {
  return (
    <div className="min-w-0 space-y-(--kit-gap) xl:flex xl:items-center xl:justify-between xl:gap-3 xl:space-y-0">
      <PageHeader
        className="mb-0"
        title="Boss assignments"
        kicker={saved ? 'Saved workspace' : undefined}
        meta={badge}
      />
      <BossAssignmentsSubnav {...tabs} />
    </div>
  )
}

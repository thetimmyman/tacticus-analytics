import type { ReactNode } from 'react'
import { PageHeader } from '@tacticus/ui-kit'

export function PlaybooksFrame({
  stageBadge,
  children
}: {
  stageBadge?: ReactNode
  children: ReactNode
}) {
  return (
    <div className="min-w-0">
      <PageHeader title="Boss Playbooks" meta={stageBadge} />
      {children}
    </div>
  )
}

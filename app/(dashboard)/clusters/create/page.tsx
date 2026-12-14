import { PageHeader } from '@tacticus/ui-kit'
import { requireAuth } from '@/app/lib/auth'
import { redirect } from 'next/navigation'
import ClusterCreationWizard from './ClusterCreationWizard'

export const metadata = {
  title: 'Create New Cluster | Guild Raid Dashboard',
  description: 'Create and configure a new guild cluster'
}

export default async function CreateClusterPage() {
  const { profile } = await requireAuth()

  if (profile.role !== 'leader') {
    redirect('/dashboard')
  }

  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader
        title="Create a cluster"
        description="Set up shared reports for your guild and its allies."
      />
      <div className="rounded-xl border border-(--card-border) bg-(--card-bg) p-(--kit-pad)">
        <ClusterCreationWizard />
      </div>
    </div>
  )
}

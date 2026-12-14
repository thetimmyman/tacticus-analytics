import { requireRole } from '@/app/lib/auth'
import { getRuntimeProfile } from '@tacticus/app-core/runtime-profile'
import { PageHeader } from '@tacticus/ui-kit'
import { ErrorMonitoringDashboard } from './ErrorMonitoringDashboard'

export const metadata = {
  title: 'Webhook health | Tacticus Analytics',
  description:
    'Check platform webhook log counts for the past 24 hours and the latest recorded successful sync.'
}

export default async function ErrorMonitoringPage() {
  await requireRole('leader')
  if (getRuntimeProfile() !== 'hosted') {
    return (
      <PageHeader
        title="Webhook health"
        description="Platform reports are available in the hosted app."
      />
    )
  }
  return <ErrorMonitoringDashboard />
}

import { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { requireAuth } from '@/app/lib/auth'
import { AdminDashboard } from './AdminDashboard'

export const metadata: Metadata = {
  title: 'Admin Dashboard | Tacticus Analytics',
  description:
    'Manage user access, homepage announcements, activity reports and assignment thresholds'
}

export default async function AdminPage() {
  const { profile } = await requireAuth()

  if (!profile?.is_app_admin) {
    redirect('/home')
  }

  const selfHosted =
    process.env.DEPLOYMENT_MODE === 'self-hosted' ||
    process.env.NEXT_PUBLIC_DEPLOYMENT === 'self-hosted'
  return <AdminDashboard selfHosted={selfHosted} />
}

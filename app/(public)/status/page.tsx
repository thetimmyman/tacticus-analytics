import { Metadata } from 'next'
import StatusPageClient from './StatusPageClient'

export const metadata: Metadata = {
  title: 'Service Status | Tacticus Analytics',
  description:
    'Check sign-in, data access and guild calculations on Tacticus Analytics.',
  robots: 'noindex, nofollow', // Don't index status page
  alternates: {
    canonical: '/status'
  }
}

export const dynamic = 'force-dynamic'

export default function StatusPage() {
  return <StatusPageClient />
}

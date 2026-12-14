import { RecoveryPanel } from '@/app/components/error/RecoveryPanel'
import { createPageMetadata } from '@/app/lib/metadata'

export const dynamic = 'force-dynamic'

export const metadata = createPageMetadata({
  title: 'Account Suspended',
  description: 'This Tacticus Analytics account has been suspended.',
  path: '/auth/suspended'
})

/** Keep this notice generic for every account. */
export default function Page() {
  return (
    <RecoveryPanel
      notice={{
        kind: 'access',
        title: 'Account suspended',
        message:
          'This account has been suspended and cannot access Tacticus Analytics.',
        guidance:
          'If you believe this is a mistake, contact an app administrator.',
        primary: { href: '/faq#report-a-problem', label: 'Get support' },
        secondary: { href: '/', label: 'Go home' }
      }}
    />
  )
}

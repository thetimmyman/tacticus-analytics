import { RecoveryPanel } from '@/app/components/error/RecoveryPanel'
import { missingPage } from '@/app/components/error/recovery'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'
export const revalidate = false

export default function NotFound() {
  return (
    <main id="main-content">
      <RecoveryPanel notice={missingPage} />
    </main>
  )
}

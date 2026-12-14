import { RecoveryPanel } from '@/app/components/error/RecoveryPanel'
import { missingGuide } from '@/app/components/error/recovery'

export default function BossNotFound() {
  return <RecoveryPanel notice={missingGuide} embedded />
}

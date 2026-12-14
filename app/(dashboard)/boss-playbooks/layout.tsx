import { ReleaseStageBadge } from '@/app/components/release/ReleaseStageBadge'
import { getFeatureReleaseStage } from '@/app/lib/services/feature-release-service'

import { PlaybooksFrame } from './PlaybooksFrame'

export default async function BossPlaybooksLayout({
  children
}: {
  children: React.ReactNode
}) {
  const stage = await getFeatureReleaseStage('boss_playbooks')

  return (
    <PlaybooksFrame
      stageBadge={
        stage &&
        stage !== 'public' && <ReleaseStageBadge stage={stage} size="md" />
      }
    >
      {children}
    </PlaybooksFrame>
  )
}

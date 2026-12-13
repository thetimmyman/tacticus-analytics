'use client'

import { WebhookDestinations } from '@/app/components/discord/WebhookDestinations'
import { clusterDestinations } from './webhook-manager/webhook-manager-shared'

export default function UnifiedWebhookManager({
  clusterId,
  active
}: {
  clusterId: string
  active: boolean
}) {
  return (
    <WebhookDestinations
      scope={{ cluster_id: clusterId }}
      title="Cluster"
      active={active}
      canManage
      groups={clusterDestinations}
    />
  )
}

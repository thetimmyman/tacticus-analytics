'use client'

import { WebhookSettings } from '@/app/(dashboard)/guild-management/settings/WebhookSettings'

export default function InlineWebhookManager(props: {
  guildCode: string
  guildName: string
  showProactiveTokenManagement: boolean
  onDraftChange?: (type: string, dirty: boolean) => void
  onBusyChange?: (type: string, busy: boolean) => void
}) {
  return <WebhookSettings {...props} canManage showLeaderboardRefresh={false} />
}

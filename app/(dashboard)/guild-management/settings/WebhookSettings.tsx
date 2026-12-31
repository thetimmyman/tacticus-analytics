'use client'

import {
  Activity,
  Award,
  Bell,
  MessageSquare,
  Shield,
  Swords,
  TestTube
} from 'lucide-react'
import {
  WebhookDestinations,
  type Destination
} from '@/app/components/discord/WebhookDestinations'
import { PROACTIVE_TOKEN_MANAGEMENT_WEBHOOK_TYPE } from '@/app/lib/discord/proactive-token-management'

interface WebhookSettingsProps {
  guildCode: string
  guildName: string
  canManage: boolean
  showProactiveTokenManagement?: boolean
  showLeaderboardRefresh?: boolean
  onBusyChange?: (type: string, busy: boolean) => void
  className?: string
  active?: boolean
  onStatusChange?: (enabled: boolean | null) => void
  onDraftChange?: (type: string, dirty: boolean) => void
}

const WEBHOOK_TYPES: Destination[] = [
  {
    type: 'leaderboard',
    name: 'Leaderboard',
    description: 'Post leaderboard updates to Discord.',
    icon: MessageSquare,
    testMessage: (guildName) =>
      `[Test] ${guildName} leaderboard webhook is connected. Automated updates will appear here.`
  },
  {
    type: 'gr_availability',
    name: 'Raid availability',
    description: 'Share token availability and player status.',
    icon: Activity,
    testMessage: (guildName) =>
      `[Test] ${guildName} token availability webhook is connected. Token summaries will display in this channel.`
  },
  {
    type: PROACTIVE_TOKEN_MANAGEMENT_WEBHOOK_TYPE,
    name: 'Proactive token alerts · Alpha',
    description: 'Warn players approaching the token cap.',
    icon: Bell,
    testMessage: (guildName) =>
      `[Test] ${guildName} proactive token webhook is connected. Alpha reminders will trigger for capped and near-cap players.`
  },
  {
    type: 'season_end',
    name: 'Season end reminder',
    description:
      'Remind your guild to use tokens and bombs before Guild Raids close.',
    icon: Bell,
    thread: true,
    testMessage: () =>
      '[Test] Season end reminders will appear here. This test does not ping a role.'
  },
  {
    type: 'season_summary',
    name: 'Season summary',
    description: 'Post awards and recap images when a season ends.',
    icon: Award,
    thread: true,
    testMessage: (guildName) =>
      `[Test] ${guildName} season summary webhook is connected. Images of the awards, bosses, loops and member standings will post here after each season ends.`
  },
  {
    type: 'boss_assignments',
    name: 'Boss assignments',
    description: 'Share the next season’s assignments.',
    icon: Shield,
    testMessage: (guildName) =>
      `[Test] ${guildName} boss assignment webhook is connected. Assignment tables will appear here when published.`
  },
  {
    type: 'diagnostic_messages',
    name: 'Diagnostic messages',
    description: 'Receive diagnostics when enabled.',
    icon: TestTube,
    testMessage: (guildName) =>
      `[Test] ${guildName} diagnostic webhook is connected. Automated diagnostic test messages will post here when enabled.`
  },
  {
    type: 'herald',
    name: 'Herald',
    description: 'Announce boss defeats and availability.',
    icon: Swords,
    testMessage: (guildName) =>
      `[Test] ${guildName} Herald webhook is connected. Defeat and availability notifications will post here after each guild raid sync.`
  }
]

export function WebhookSettings({
  guildCode,
  guildName,
  showProactiveTokenManagement = false,
  showLeaderboardRefresh = true,
  ...options
}: WebhookSettingsProps) {
  const entries = WEBHOOK_TYPES.filter(
    (item) =>
      item.type !== PROACTIVE_TOKEN_MANAGEMENT_WEBHOOK_TYPE ||
      showProactiveTokenManagement
  )
  return (
    <WebhookDestinations
      {...options}
      showLeaderboardRefresh={showLeaderboardRefresh}
      title={guildName}
      scope={{ guild_code: guildCode }}
      groups={[{ entries }]}
    />
  )
}

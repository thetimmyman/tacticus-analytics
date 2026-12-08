import type { Meta, StoryObj } from '@storybook/react-vite'
import { MemberListTable } from '@/app/(dashboard)/guild-management/members/components/MemberListTable'
import type {
  ExtendedMember,
  SortColumn,
  TokenUsageData
} from '@/app/(dashboard)/guild-management/members/components/types'

/**
 * Visual qualification fixtures for collapsed record rows, using the members
 * list with invented members. Rendered at phone width the rows are collapsed;
 * at desktop width the table is shown unchanged.
 */

const meta: Meta = {
  title: 'UI/Mobile/Collapsible rows',
  parameters: { layout: 'fullscreen' }
}

export default meta

type Story = StoryObj

function member(overrides: Partial<ExtendedMember>): ExtendedMember {
  return {
    display_name: 'Example Member',
    guild_code: 'DEMO',
    player_id: 'demo-0',
    role: 'member',
    user_id: null,
    hasApiKey: true,
    api_key_is_valid: true,
    boss_preferences: null,
    officer_notes: null,
    primary_boss: null,
    secondary_boss: null,
    primary_team: null,
    secondary_team: null,
    tertiary_team: null,
    avatar_unit_id: null,
    player_level: null,
    ...overrides
  } as ExtendedMember
}

const names = [
  'Example Vanguard Alpha with a deliberately long display name',
  'Sample Member B',
  'Sample Member C',
  'Sample Member D',
  'Sample Member E',
  'Sample Member F'
]
const roles = ['leader', 'officer', 'member', 'member', 'member', 'member']

const members = names.map((name, index) =>
  member({
    display_name: name,
    player_id: `demo-${index}`,
    role: roles[index] as ExtendedMember['role'],
    user_id: index % 2 === 0 ? `user-${index}` : null,
    player_level: 20 + index,
    primary_boss: index === 0 ? 'prime' : null,
    officer_notes: index === 1 ? 'Invented note about availability.' : null
  })
)

const tokenData: Record<string, TokenUsageData> = Object.fromEntries(
  members.slice(0, 4).map((m, index) => [
    m.display_name,
    {
      tokens_used: 0,
      max_possible: 3,
      tokens_available: index % 3,
      token_next_in_seconds: 7200,
      bombs_available: index % 2
    } satisfies TokenUsageData
  ])
)

function Members({
  tokenDataLoading = false,
  tokenDataError = null
}: {
  tokenDataLoading?: boolean
  tokenDataError?: string | null
}) {
  return (
    <div className="mx-auto w-full max-w-[1200px] p-3 pb-24">
      <MemberListTable
        members={members}
        tokenData={tokenData}
        tokenDataLoading={tokenDataLoading}
        tokenDataError={tokenDataError}
        bossPerformanceData={{}}
        metaTeams={[]}
        selectedSeason="140"
        sortConfig={{ column: 'player' as SortColumn, direction: 'asc' }}
        onSort={() => {}}
        onOpenAction={() => {}}
        canEditMember={(m) => m.player_id !== 'demo-1'}
        canInviteMember
      />
    </div>
  )
}

export const Observed: Story = { render: () => <Members /> }
export const Loading: Story = {
  render: () => <Members tokenDataLoading />
}
export const Degraded: Story = {
  render: () => <Members tokenDataError="service unavailable" />
}

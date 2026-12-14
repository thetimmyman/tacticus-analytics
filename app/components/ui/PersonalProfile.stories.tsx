import {
  MemberProfile,
  MemberUnavailable
} from '@/app/(dashboard)/profile/[id]/MemberProfile'
import ChangePasswordClient from '@/app/(dashboard)/profile/change-password/ChangePasswordClient'
import { EditProfileView } from '@/app/(dashboard)/profile/edit/EditProfileClient'
import type { PlayerMapping } from '@tacticus/app-core/types'
import { ThemeProvider } from '@/app/components/ThemeProvider'
import {
  WinterThemeProvider,
  BossEasterEggProvider
} from '@/app/components/seasonal'
import type { Meta, StoryObj } from '@storybook/nextjs-vite'
import { RadixTooltipProvider } from '@tacticus/ui-kit/radix-tooltip'
import { ExampleShell } from '../../../.storybook/fixtures/ExampleShell'
import {
  profileApi,
  profileScene
} from '../../../.storybook/fixtures/personal-profile'
import { PersonalProfile } from '@/app/(dashboard)/profile/PersonalProfile'
import { ProfileOverview } from '@/app/(dashboard)/profile/ProfileOverview'
import { ReweaveLink } from '@/app/(dashboard)/profile/ReweaveLink'

const meta: Meta = {
  title: 'UI/Personal profile',
  parameters: {
    layout: 'fullscreen',
    nextjs: { navigation: { pathname: '/profile', query: { season: '112' } } }
  },
  beforeEach: () => {
    const original = window.fetch
    const fixture = profileApi()
    window.fetch = async (input, init) => {
      const url = new URL(
        input instanceof Request ? input.url : String(input),
        location.origin
      )
      if (url.pathname.startsWith('/api/')) return fixture(url, init)
      return original(input, init)
    }
    return () => {
      window.fetch = original
    }
  }
}
export default meta
type Story = StoryObj<typeof meta>

function ProfileExample() {
  const scene = profileScene()
  const long = scene === 'long-labels'
  const local = scene === 'desktop'
  const empty = scene === 'empty'
  const unlinked = empty || scene === 'link-required'
  const ready = !empty && scene !== 'key-retry'
  return (
    <ExampleShell role="member">
      <RadixTooltipProvider>
        <PersonalProfile
          details={{
            displayLabel: long
              ? 'ExampleMemberWithAnExceedinglyLongUnbrokenDisplayLabel'
              : 'Vanguard',
            role: 'Member',
            local,
            avatarUrl: '/images/portraits/ultraInceptorSgt.webp',
            guildLabel: empty
              ? 'No guild'
              : long
                ? 'Example guild with a long name across several lines'
                : 'Example Legion',
            level: empty ? null : 57,
            power: empty ? null : 2184953,
            playerId: empty ? null : 'Example player',
            email: long
              ? 'very.long.example.member.name.for.wrapping@example.invalid'
              : 'example@example.invalid',
            timezone: 'America/New_York',
            active: !empty,
            joined: '2025-05-12T14:00:00Z',
            discord: unlinked
              ? null
              : long
                ? 'ExampleAliasForAnAccountWithAnUnusuallyLongDisplayLabel'
                : 'Example alias',
            discordLinked: !local && !unlinked,
            canLink: !local,
            preferences:
              empty || scene === 'role-setup'
                ? []
                : ['Mechanical', 'Multi-hit', 'Psyker'],
            theme: 'Guild theme',
            shareUrl: empty ? null : 'https://example.invalid/profile'
          }}
          userId="example-user"
          guildCode={empty ? null : 'EXAMPLE'}
          googleAuth={!local}
          linkRequired={scene === 'link-required'}
          returnTo="/home"
          overview={
            <ProfileOverview
              local={local}
              id="api-key"
              statsHref="/player-stats?season=112"
            >
              <ReweaveLink
                hasKey={ready}
                keyValid={ready && scene !== 'rejected'}
                lastVerified={ready ? '2026-09-01T12:00:00Z' : null}
                unavailable={scene === 'key-unavailable'}
              />
            </ProfileOverview>
          }
        />
      </RadixTooltipProvider>
    </ExampleShell>
  )
}
const profile = (): Story => ({ render: () => <ProfileExample /> })
export const Member = profile()
export const RoleSetup = profile()
export const RoleUnmapped = profile()
export const RoleZero = profile()
export const RoleUnavailable = profile()
export const ActivityUnlinked = profile()
export const Desktop = profile()
export const Empty = profile()
export const Rejected = profile()
export const LinkRequired = profile()
export const LongLabels = profile()
export const KeyRetry = profile()
export const UnlinkRetry = profile()
export const KeyUnavailable = profile()
export const Retry = profile()
export const Pending = profile()
export const ExportPending = profile()
export const ExportRetry = profile()
export const ExportExpired = profile()
export const ExportFailed = profile()
export const Fresh = profile()
export const AlertsOff = profile()
export const AlertsRetry = profile()
export const AlertsLink = profile()
export const TeamsRetry = profile()
export const Blocked = profile()
export const NoBot = profile()
export const BotSetup = profile()
export const BossReadRetry = profile()
export const BossSaveRetry = profile()
export const BossMissing = profile()
export const BossLegacy = profile()
export const BossPending = profile()
export const NoBosses = profile()

function ThemeExample() {
  const profile = {
    user_id: 'example-user',
    role: 'member',
    guild_code: profileScene() === 'themes-guild' ? 'IW' : 'EXAMPLE',
    theme_preference: 'dark'
  } as PlayerMapping
  return (
    <ThemeProvider profile={profile}>
      <WinterThemeProvider>
        <BossEasterEggProvider>
          <ProfileExample />
        </BossEasterEggProvider>
      </WinterThemeProvider>
    </ThemeProvider>
  )
}
const themeExample = (): Story => ({
  parameters: { dashboardTheme: true },
  render: () => <ThemeExample />
})
export const Themes = themeExample()
export const ThemesRetry = themeExample()
export const ThemesGuild = themeExample()
export const ThemesPending = themeExample()

function Editor() {
  const scene = profileScene()
  const local = scene === 'editor-desktop'
  const legacy = scene === 'editor-legacy'
  const empty = scene === 'editor-empty'
  const profile = {
    user_id: 'example-user',
    guild_code: 'EXAMPLE',
    role: 'member',
    theme_preference: 'dark'
  } as PlayerMapping
  return (
    <ThemeProvider profile={profile}>
      <ExampleShell role="member">
        <RadixTooltipProvider>
          <EditProfileView
            userId="example-user"
            desktop={local}
            hasDiscordLinked={!local && !legacy && !empty}
            canManageDiscord
            initialProfile={{
              display_name: legacy
                ? 'ExampleMemberWithAnExtremelyLongUnbrokenDisplayNameForWrapping'
                : 'Vanguard',
              avatar_url: '/images/portraits/ultraInceptorSgt.webp',
              player_id: 'example-profile-for-team-preferences',
              timezone: empty
                ? undefined
                : legacy
                  ? 'Pacific/Chatham'
                  : 'America/New_York',
              discord_username: empty ? undefined : 'example-member',
              tacticus_share_url: empty
                ? undefined
                : 'https://example.invalid/roster/share',
              has_api_key: !empty,
              api_key_is_valid: scene !== 'editor-retry',
              api_key_unavailable: scene === 'editor-unavailable',
              theme_preference: 'dark',
              primary_team: empty ? null : 'Mechanical',
              secondary_team: empty ? null : 'Multi-hit',
              tertiary_team: empty ? null : legacy ? 'Previous team' : 'Psyker'
            }}
            teamsUnavailable={scene === 'editor-unavailable'}
            teamOptions={
              empty
                ? []
                : ['Mechanical', 'Multi-hit', 'Psyker', 'Summons', 'Other']
            }
          />
        </RadixTooltipProvider>
      </ExampleShell>
    </ThemeProvider>
  )
}

const editor = (): Story => ({
  parameters: {
    dashboardTheme: true,
    nextjs: { navigation: { pathname: '/profile/edit' } }
  },
  render: () => <Editor />
})
export const EditorLinked = editor()
export const EditorEmpty = editor()
export const EditorLegacy = editor()
export const EditorUnavailable = editor()
export const EditorRetry = editor()
export const EditorPending = editor()
export const EditorPartial = editor()
export const EditorDesktop = editor()

const password = (): Story => ({
  parameters: {
    nextjs: { navigation: { pathname: '/profile/change-password' } }
  },
  render: () => (
    <ExampleShell role="member">
      <RadixTooltipProvider>
        <ChangePasswordClient userEmail="example@example.invalid" />
      </RadixTooltipProvider>
    </ExampleShell>
  )
})
export const PasswordChange = password()
export const PasswordCode = password()
export const PasswordFailure = password()
export const PasswordRetry = password()
export const PasswordPending = password()

function MemberExample() {
  const scene = profileScene()
  const long = scene === 'member-long'
  return (
    <ExampleShell role="member">
      {scene === 'member-missing' || scene === 'member-retry' ? (
        <MemberUnavailable retry={scene === 'member-retry'} />
      ) : (
        <MemberProfile
          name={
            long
              ? 'ExampleMemberWithAnUnbrokenDisplayNameAcrossManyLines'
              : 'Example Vanguard'
          }
          guild={
            long
              ? 'Example guild with an especially long name'
              : 'Example Legion'
          }
          role={long ? 'Leader' : 'Officer'}
          cluster={scene === 'member-unknown' ? null : 'EXAMPLE'}
          lastSync={scene === 'member-unknown' ? null : '2026-03-12T14:36:00Z'}
        />
      )}
    </ExampleShell>
  )
}

const member = (): Story => ({ render: () => <MemberExample /> })
export const MemberDetails = member()
export const MemberLong = member()
export const MemberMissing = member()
export const MemberUnknown = member()
export const MemberRetry = member()
